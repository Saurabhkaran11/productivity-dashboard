"""Sign-up, sign-in, email confirmation and password reset."""
import hashlib
import hmac
import re
import secrets
import time

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

import mailer
from auth import (
    create_token, email_allowed, get_current_user, hash_password, public_user, verify_password,
)
from database import get_db
from google_integration import FRONTEND_URL
from models import EmailRequest, LoginRequest, RegisterRequest, ResetPasswordRequest, VerifyEmailRequest
from rate_limit import rate_limit
from vault import APP_SECRET

router = APIRouter()

MIN_PASSWORD = 8
MAX_PASSWORD = 256
CODE_TTL = 15 * 60
RESET_TTL = 60 * 60
RESEND_WAIT = 60
SENDS_PER_HOUR = 5
CODE_ATTEMPTS = 5
EMAIL = re.compile(r"[^@\s,;<>\"]+@[^@\s,;<>\"]+\.[^@\s,;<>\"]+")

# Checked when no account matches, so a missing account takes as long as a
# wrong password and response times do not reveal who has an account.
_DUMMY_HASH = hash_password(secrets.token_hex(16))


# ---------- Helpers ----------

def _clean_email(value: str) -> str:
    email = value.strip().lower()
    if len(email) > 254 or not EMAIL.fullmatch(email):
        raise HTTPException(400, "Enter a valid email address.")
    return email


def _check_new_password(password: str):
    if len(password) < MIN_PASSWORD:
        raise HTTPException(400, f"Use at least {MIN_PASSWORD} characters for the password.")
    if len(password) > MAX_PASSWORD:
        raise HTTPException(400, f"Use at most {MAX_PASSWORD} characters for the password.")


def _find(column: str, value):
    conn = get_db()
    try:
        c = conn.cursor()
        c.execute(f"SELECT * FROM users WHERE {column} = ?", (value,))
        row = c.fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def _session(user_id: int) -> dict:
    user = _find("id", user_id)
    return {"token": create_token(user["id"], user["session_version"]), "user": public_user(user)}


def _digest(user_id: int, purpose: str, secret: str) -> str:
    return hmac.new(APP_SECRET.encode(), f"{purpose}:{user_id}:{secret}".encode(), hashlib.sha256).hexdigest()


def _issue(user_id: int, purpose: str, secret: str, ttl: int) -> bool:
    """Save a one-time secret. False means one was sent too recently."""
    now = int(time.time())
    conn = get_db()
    try:
        c = conn.cursor()
        c.execute("SELECT * FROM account_tokens WHERE user_id = ? AND purpose = ?", (user_id, purpose))
        row = c.fetchone()
        sends, window = (row["sends"], row["window_start"]) if row else (0, now)
        if now - window >= 3600:
            sends, window = 0, now
        if row and (now - row["sent_at"] < RESEND_WAIT or sends >= SENDS_PER_HOUR):
            return False
        c.execute(
            """INSERT INTO account_tokens (user_id, purpose, token_hash, expires_at, attempts, sends, window_start, sent_at)
               VALUES (?, ?, ?, ?, 0, ?, ?, ?)
               ON CONFLICT (user_id, purpose) DO UPDATE SET
                 token_hash=excluded.token_hash, expires_at=excluded.expires_at, attempts=0,
                 sends=excluded.sends, window_start=excluded.window_start, sent_at=excluded.sent_at""",
            (user_id, purpose, _digest(user_id, purpose, secret), now + ttl, sends + 1, window, now),
        )
        conn.commit()
        return True
    finally:
        conn.close()


def _use(c, user_id: int, purpose: str, secret: str) -> bool:
    """Spend a one-time secret. The row stays, so the hourly email limit holds."""
    c.execute(
        "UPDATE account_tokens SET token_hash = '' "
        "WHERE user_id = ? AND purpose = ? AND token_hash = ? AND expires_at > ?",
        (user_id, purpose, _digest(user_id, purpose, secret), int(time.time())),
    )
    return c.rowcount == 1


def drop_unproven_access(c, user_id: int):
    """Remove what somebody else may have set up on an unconfirmed account.

    Anyone can sign up with another person's address. When the real owner shows
    up, a Google link or report address added before then must not stay.
    """
    c.execute(
        "UPDATE users SET password_hash=NULL, google_sub=NULL, google_access_token=NULL, google_refresh_token=NULL, "
        "google_email=NULL, google_scopes='', google_products='[]' WHERE id=?",
        (user_id,),
    )
    c.execute(
        "UPDATE user_settings SET smtp_host=NULL, smtp_user=NULL, smtp_password=NULL, recipient=NULL, "
        "daily_report=0, weekly_report=0 WHERE user_id=?",
        (user_id,),
    )


# ---------- Emails (sent after the response, so timing reveals nothing) ----------

def _send_code(user: dict):
    code = f"{secrets.randbelow(10 ** 8):08d}"
    if _issue(user["id"], "verify", code, CODE_TTL):
        mailer.send(
            user["email"], f"Your MyLife code is {code[:4]} {code[4:]}",
            f"Enter this code in MyLife to confirm your email:\n\n{code[:4]} {code[4:]}\n\n"
            "It works for 15 minutes. Do not share it with anyone.\n\n"
            "If you did not sign up for MyLife, ignore this email.\n",
        )


def _send_reset(user: dict):
    secret = secrets.token_urlsafe(32)
    if _issue(user["id"], "reset", secret, RESET_TTL):
        # The part after # is never sent to a server, so it stays out of logs.
        link = f"{FRONTEND_URL.rstrip('/')}/#reset={user['id']}.{secret}"
        mailer.send(
            user["email"], "Choose a new MyLife password",
            f"Open this link to choose a new password:\n\n{link}\n\n"
            "It works once, for 1 hour. If you did not ask for this, ignore this email. "
            "Your password has not changed.\n",
        )


def _send_already_registered(user: dict):
    if _issue(user["id"], "notice", secrets.token_hex(16), 0):
        mailer.send(
            user["email"], "You already have a MyLife account",
            "Someone tried to sign up for MyLife with this email, but it already has an account.\n\n"
            f"If it was you, sign in at {FRONTEND_URL.rstrip('/')} or choose \"Forgot password?\" there.\n"
            "If it was not you, ignore this email. Nothing has changed.\n",
        )


def _send_password_changed(user: dict):
    mailer.send(
        user["email"], "Your MyLife password was changed",
        "Your MyLife password was just changed, and every device was signed out.\n\n"
        "If this was not you, choose \"Forgot password?\" on the sign-in page now.\n",
    )


# ---------- Endpoints ----------

@router.post("/auth/register")
def register(req: RegisterRequest, background: BackgroundTasks, _=Depends(rate_limit(limit=10, window=60))):
    name = req.name.strip()[:200]
    if not name:
        raise HTTPException(400, "Enter your name.")
    email = _clean_email(req.email)
    _check_new_password(req.password)
    if not email_allowed(email):
        raise HTTPException(403, "This email domain is not allowed. Contact the administrator.")

    password_hash = hash_password(req.password)
    conn = get_db()
    try:
        c = conn.cursor()
        c.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING",
            (name, email, password_hash),
        )
        created = c.rowcount == 1
        conn.commit()
    finally:
        conn.close()

    user = _find("email", email)
    if not mailer.configured():
        if not created:
            raise HTTPException(409, "An account with this email already exists")
        return _session(user["id"])

    # The same answer either way, so this page cannot be used to find accounts.
    background.add_task(_send_already_registered if user["email_verified"] else _send_code, user)
    return {"verification_required": True, "email": email}


@router.post("/auth/login")
def login(req: LoginRequest, background: BackgroundTasks, _=Depends(rate_limit(limit=15, window=60))):
    user = _find("email", req.email.strip().lower())
    stored = (user or {}).get("password_hash")
    if not verify_password(req.password[:MAX_PASSWORD * 4], stored or _DUMMY_HASH) or not stored:
        raise HTTPException(401, "Invalid email or password")
    if mailer.configured() and not user["email_verified"]:
        background.add_task(_send_code, user)
        return {"verification_required": True, "email": user["email"]}
    return _session(user["id"])


@router.post("/auth/verify")
def verify_email(req: VerifyEmailRequest, _=Depends(rate_limit(limit=15, window=60, scope="verify"))):
    """Confirm the address, and keep only the password typed by whoever has the code."""
    wrong = HTTPException(400, "That code is wrong or has expired. Check it, or ask for a new one.")
    user = _find("email", req.email.strip().lower())
    code = re.sub(r"\D", "", req.code)
    if not user or user["email_verified"] or len(code) != 8:
        raise wrong
    same_password = bool(user["password_hash"]) and verify_password(req.password, user["password_hash"])
    if not same_password:
        _check_new_password(req.password)
    new_hash = user["password_hash"] if same_password else hash_password(req.password)

    conn = get_db()
    try:
        c = conn.cursor()
        # Counting before comparing means parallel guesses cannot pass the limit.
        c.execute(
            "UPDATE account_tokens SET attempts = attempts + 1 WHERE user_id = ? AND purpose = 'verify' AND attempts < ?",
            (user["id"], CODE_ATTEMPTS),
        )
        counted = c.rowcount == 1
        conn.commit()
        if not counted or not _use(c, user["id"], "verify", code):
            raise wrong
        if not same_password:
            drop_unproven_access(c, user["id"])
        c.execute(
            "UPDATE users SET password_hash = ?, email_verified = 1, session_version = session_version + 1 WHERE id = ?",
            (new_hash, user["id"]),
        )
        conn.commit()
    finally:
        conn.close()
    return _session(user["id"])


@router.post("/auth/verify/resend")
def resend_code(req: EmailRequest, background: BackgroundTasks, _=Depends(rate_limit(limit=10, window=60, scope="mail"))):
    user = _find("email", req.email.strip().lower())
    if mailer.configured() and user and not user["email_verified"]:
        background.add_task(_send_code, user)
    return {"status": "ok"}


@router.post("/auth/password/forgot")
def forgot_password(req: EmailRequest, background: BackgroundTasks, _=Depends(rate_limit(limit=10, window=60, scope="mail"))):
    if not mailer.configured():
        raise HTTPException(400, "Password reset is not set up on this site. Contact the administrator.")
    user = _find("email", req.email.strip().lower())
    if user:
        background.add_task(_send_reset, user)
    return {"status": "ok"}


@router.post("/auth/password/reset")
def reset_password(req: ResetPasswordRequest, background: BackgroundTasks, _=Depends(rate_limit(limit=15, window=60, scope="reset"))):
    expired = HTTPException(400, "This link has expired or was already used. Ask for a new one.")
    _check_new_password(req.password)
    user_id, _sep, secret = req.token.partition(".")
    user = _find("id", int(user_id)) if re.fullmatch(r"[0-9]{1,9}", user_id) else None
    if not user or not secret:
        raise expired
    conn = get_db()
    try:
        c = conn.cursor()
        if not _use(c, user["id"], "reset", secret):
            raise expired
        if not user["email_verified"]:
            drop_unproven_access(c, user["id"])
        c.execute(
            "UPDATE users SET password_hash = ?, email_verified = 1, session_version = session_version + 1 WHERE id = ?",
            (hash_password(req.password), user["id"]),
        )
        conn.commit()
    finally:
        conn.close()
    background.add_task(_send_password_changed, user)
    return _session(user["id"])


@router.get("/auth/me")
def me(user: dict = Depends(get_current_user)):
    return public_user(user)
