"""Encrypts the Google tokens and email passwords saved in the database.

Someone who gets a copy of the database cannot use them without the key, which
lives only in the environment.
"""
import base64
import logging
import os

from cryptography.fernet import Fernet, InvalidToken, MultiFernet
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

log = logging.getLogger("mylife")

APP_SECRET = os.environ.get("APP_SECRET") or "my-life-dashboard-local-secret-change-me"
# These values are published in this repository, so they protect nothing.
PUBLIC_SECRETS = {
    "my-life-dashboard-local-secret-change-me",
    "change-me-in-production",
    "change-me-to-a-long-random-string",
}
PREFIX = "enc:v1:"
SECRET_COLUMNS = {
    "users": ("id", ("google_access_token", "google_refresh_token")),
    "user_settings": ("user_id", ("smtp_password",)),
}


def require_private_secret():
    """Refuse to run a live site with a secret anyone can read on GitHub."""
    live = os.environ.get("DATABASE_URL") or os.environ.get("FRONTEND_URL", "").startswith("https://")
    if live and APP_SECRET in PUBLIC_SECRETS:
        raise RuntimeError(
            "APP_SECRET is not set to a private value. Create one with 'openssl rand -hex 32', "
            "add it to the environment, then start the app again."
        )


def _fernet(secret: str) -> Fernet:
    key = HKDF(algorithm=SHA256(), length=32, salt=None, info=b"mylife saved secrets").derive(secret.encode())
    return Fernet(base64.urlsafe_b64encode(key))


# The first key encrypts. The others only read, so a key can be replaced by
# putting the new one in front: ENCRYPTION_KEY=new,old. APP_SECRET is always
# last because it is the key in use until ENCRYPTION_KEY is set.
_KEYS = [_fernet(k.strip()) for k in os.environ.get("ENCRYPTION_KEY", "").split(",") if k.strip()]
_KEYS.append(_fernet(APP_SECRET))
_ALL = MultiFernet(_KEYS)


def encrypt(value):
    if not value:
        return value
    return PREFIX + _KEYS[0].encrypt(value.encode()).decode()


def decrypt(value):
    """Return the plain value. None means the key that encrypted it is gone."""
    if not value or not value.startswith(PREFIX):
        return value
    try:
        return _ALL.decrypt(value[len(PREFIX):].encode()).decode()
    except InvalidToken:
        log.error("A saved secret could not be decrypted. Check ENCRYPTION_KEY and APP_SECRET.")
        return None


def open_row(row) -> dict:
    """Copy a users or user_settings row with its secrets decrypted."""
    data = dict(row)
    for _, columns in SECRET_COLUMNS.values():
        for column in columns:
            if data.get(column):
                data[column] = decrypt(data[column])
    return data


def _is_current(value: str) -> bool:
    if not value.startswith(PREFIX):
        return False
    try:
        _KEYS[0].decrypt(value[len(PREFIX):].encode())
        return True
    except InvalidToken:
        return False


def encrypt_saved_secrets(cursor):
    """Encrypt values saved by older versions, or with an older key."""
    for table, (key, columns) in SECRET_COLUMNS.items():
        for column in columns:
            cursor.execute(f"SELECT {key} AS id, {column} AS value FROM {table} WHERE {column} IS NOT NULL")
            for row in cursor.fetchall():
                old = row["value"]
                plain = None if not old or _is_current(old) else decrypt(old)
                if plain:
                    # Comparing the old value avoids undoing a change made meanwhile.
                    cursor.execute(
                        f"UPDATE {table} SET {column} = ? WHERE {key} = ? AND {column} = ?",
                        (encrypt(plain), row["id"], old),
                    )
