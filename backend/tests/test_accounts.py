import json
import re
import unittest
from unittest import mock

from support import call

import auth
import database
import google_integration as gi
import main
import mailer
import rate_limit
import vault

PASSWORD = "first-password"
NEW = "second-password"


def run(sql, args=()):
    conn = database.get_db()
    c = conn.cursor()
    c.execute(sql, args)
    rows = [dict(r) for r in c.fetchall()] if sql.startswith("SELECT") else None
    conn.commit()
    conn.close()
    return rows


class Base(unittest.TestCase):
    mail = True

    def setUp(self):
        database.init_db()
        for table in ("account_tokens", "user_settings", "oauth_states"):
            run(f"DELETE FROM {table}")
        run("DELETE FROM users WHERE email LIKE ?", ("%@acc.example",))
        rate_limit._limiter = rate_limit.RateLimiter()
        self.sent = []
        for target, name, value in (
            (mailer, "HOST", "mail.example" if self.mail else ""),
            (mailer, "FROM", "app@acc.example"),
            (mailer, "_deliver", self.sent.append),
        ):
            patch = mock.patch.object(target, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def post(self, path, **body):
        return call("POST", path, body)

    def register(self, email="ann@acc.example", password=PASSWORD):
        return self.post("/auth/register", name="Ann", email=email, password=password)

    def code(self):
        return re.search(r"\d{4} \d{4}", self.sent[-1].get_content()).group()

    def link(self):
        return re.search(r"#reset=(\S+)", self.sent[-1].get_content()).group(1)

    def signed_up(self, email="ann@acc.example"):
        self.register(email)
        return self.post("/auth/verify", email=email, code=self.code(), password=PASSWORD).json()["token"]

    def me(self, token):
        return call("GET", "/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code

    def user(self, email="ann@acc.example"):
        return run("SELECT * FROM users WHERE email = ?", (email,))[0]

    def later(self, seconds=61):
        run("UPDATE account_tokens SET sent_at = sent_at - ?", (seconds,))


class VerifyTest(Base):
    def test_sign_up_needs_the_code(self):
        res = self.register()
        self.assertEqual(res.json(), {"verification_required": True, "email": "ann@acc.example"})
        self.assertEqual(self.sent[0]["To"], "ann@acc.example")
        login = self.post("/auth/login", email="ann@acc.example", password=PASSWORD)
        self.assertNotIn("token", login.json())
        done = self.post("/auth/verify", email="ann@acc.example", code=self.code(), password=PASSWORD)
        self.assertEqual(self.me(done.json()["token"]), 200)
        self.assertIn("token", self.post("/auth/login", email="ann@acc.example", password=PASSWORD).json())

    def test_code_works_once_and_stops_after_five_guesses(self):
        self.register()
        code = self.code()
        wrong = "0000 0000" if code != "0000 0000" else "1111 1111"
        for _ in range(5):
            self.assertEqual(self.post("/auth/verify", email="ann@acc.example", code=wrong, password=PASSWORD).status_code, 400)
        self.assertEqual(self.post("/auth/verify", email="ann@acc.example", code=code, password=PASSWORD).status_code, 400)
        self.later()
        self.post("/auth/verify/resend", email="ann@acc.example")
        code = self.code()
        self.assertEqual(self.post("/auth/verify", email="ann@acc.example", code=code, password=PASSWORD).status_code, 200)
        self.assertEqual(self.post("/auth/verify", email="ann@acc.example", code=code, password=PASSWORD).status_code, 400)

    def test_expired_code(self):
        self.register()
        run("UPDATE account_tokens SET expires_at = 1")
        self.assertEqual(self.post("/auth/verify", email="ann@acc.example", code=self.code(), password=PASSWORD).status_code, 400)

    def test_emails_are_limited(self):
        self.register()
        self.post("/auth/verify/resend", email="ann@acc.example")
        self.assertEqual(len(self.sent), 1)
        for _ in range(8):
            self.later()
            self.post("/auth/verify/resend", email="ann@acc.example")
        self.assertEqual(len(self.sent), 5)

    def test_password_of_someone_who_used_your_email_is_dropped(self):
        self.register(password="attacker-password")
        run("INSERT INTO user_settings (user_id, recipient, daily_report) VALUES (?, 'x@evil.example', 1)", (self.user()["id"],))
        self.later()
        self.register(password=PASSWORD)
        self.assertEqual(self.post("/auth/verify", email="ann@acc.example", code=self.code(), password=PASSWORD).status_code, 200)
        self.assertEqual(self.post("/auth/login", email="ann@acc.example", password="attacker-password").status_code, 401)
        self.assertEqual(run("SELECT recipient, daily_report FROM user_settings"), [{"recipient": None, "daily_report": 0}])

    def test_sign_up_does_not_reveal_accounts(self):
        self.signed_up()
        known = self.register()
        new = self.register("new@acc.example")
        self.assertEqual((known.status_code, set(known.json())), (new.status_code, set(new.json())))
        self.assertIn("already", self.sent[-2]["Subject"])

    def test_old_sessions_of_unconfirmed_accounts_end(self):
        self.register()
        self.assertEqual(self.me(auth.create_token(self.user()["id"])), 401)

    def test_bad_input(self):
        for body in (dict(email="no-at"), dict(email="a@b.example\nBcc: x@y.example"), dict(password="short"), dict(password="x" * 300)):
            self.assertEqual(self.register(**body).status_code, 400, body)


class ResetTest(Base):
    def test_reset_signs_out_other_devices_and_works_once(self):
        old = self.signed_up()
        self.post("/auth/password/forgot", email="ann@acc.example")
        token = self.link()
        self.assertEqual(self.post("/auth/password/reset", token=token, password="short").status_code, 400)
        res = self.post("/auth/password/reset", token=token, password=NEW)
        self.assertEqual(self.me(res.json()["token"]), 200)
        self.assertEqual(self.me(old), 401)
        self.assertEqual(self.post("/auth/login", email="ann@acc.example", password=PASSWORD).status_code, 401)
        self.assertIn("token", self.post("/auth/login", email="ann@acc.example", password=NEW).json())
        self.assertEqual(self.post("/auth/password/reset", token=token, password=NEW).status_code, 400)
        self.assertIn("changed", self.sent[-1]["Subject"])

    def test_unknown_email_gets_the_same_answer(self):
        self.signed_up()
        known = self.post("/auth/password/forgot", email="ann@acc.example")
        count = len(self.sent)
        unknown = self.post("/auth/password/forgot", email="nobody@acc.example")
        self.assertEqual((known.status_code, known.json()), (unknown.status_code, unknown.json()))
        self.assertEqual(len(self.sent), count)

    def test_link_is_bound_to_one_account_and_expires(self):
        self.signed_up()
        self.signed_up("bob@acc.example")
        self.post("/auth/password/forgot", email="ann@acc.example")
        token = self.link()
        other = f"{self.user('bob@acc.example')['id']}.{token.split('.', 1)[1]}"
        for bad in (other, "", ".", "x.y", "999999999.abc", token.split(".")[0] + "."):
            self.assertEqual(self.post("/auth/password/reset", token=bad, password=NEW).status_code, 400, bad)
        run("UPDATE account_tokens SET expires_at = 1")
        self.assertEqual(self.post("/auth/password/reset", token=token, password=NEW).status_code, 400)

    def test_secrets_are_not_saved_in_plain_text(self):
        self.register()
        code = self.code().replace(" ", "")
        self.post("/auth/password/forgot", email="ann@acc.example")
        saved = json.dumps(run("SELECT * FROM account_tokens"))
        self.assertNotIn(self.link().split(".", 1)[1], saved)
        self.assertNotIn(code, saved)


class NoMailTest(Base):
    mail = False

    def test_works_as_before_without_a_mail_account(self):
        res = self.register()
        self.assertEqual(self.me(res.json()["token"]), 200)
        self.assertEqual(self.register().status_code, 409)
        self.assertEqual(self.post("/auth/password/forgot", email="ann@acc.example").status_code, 400)
        self.assertEqual(self.sent, [])


class GoogleTest(Base):
    def sign_in(self, verified=True, email="ann@acc.example"):
        state = main._create_oauth_state("sign_in")
        info = {"sub": "g-1", "email": email, "name": "Ann", "email_verified": verified}
        with mock.patch.object(gi, "google_configured", return_value=True), \
                mock.patch.object(gi, "exchange_code", return_value={"access_token": "t"}), \
                mock.patch.object(gi, "get_userinfo", return_value=info):
            return call("GET", f"/auth/google/callback?code=c&state={state}")

    def test_unconfirmed_google_email_is_refused(self):
        self.assertEqual(self.sign_in(verified=False).status_code, 403)

    def test_owner_takes_back_an_unconfirmed_account(self):
        self.register(password="attacker-password")
        stolen = auth.create_token(self.user()["id"])
        location = self.sign_in().headers["location"]
        self.assertIn("/login#google_token=", location)
        self.assertEqual(self.me(location.split("google_token=")[1]), 200)
        self.assertEqual(self.me(stolen), 401)
        self.assertEqual(self.post("/auth/login", email="ann@acc.example", password="attacker-password").status_code, 401)

    def test_confirmed_account_keeps_its_password(self):
        self.signed_up()
        self.assertEqual(self.sign_in().status_code, 303)
        self.assertIn("token", self.post("/auth/login", email="ann@acc.example", password=PASSWORD).json())


class VaultTest(Base):
    def test_smtp_password_is_encrypted_and_never_returned(self):
        head = {"Authorization": f"Bearer {self.signed_up()}"}
        cfg = {"smtp_host": "smtp.acc.example", "smtp_port": 587, "smtp_user": "me", "smtp_password": "app-pass"}

        def save(**change):
            self.assertEqual(call("PUT", "/settings/email", {**cfg, **change}, head).status_code, 200)
            return run("SELECT smtp_password FROM user_settings")[0]["smtp_password"]

        saved = save()
        self.assertTrue(saved.startswith(vault.PREFIX))
        self.assertEqual(vault.decrypt(saved), "app-pass")
        got = call("GET", "/settings/email", headers=head)
        self.assertNotIn("app-pass", got.text)
        self.assertNotIn(vault.PREFIX, got.text)
        self.assertTrue(got.json()["smtp_password_saved"])
        self.assertEqual(vault.decrypt(save(smtp_password="")), "app-pass")
        self.assertFalse(save(smtp_password="", smtp_host="smtp.evil.example"))

    def test_report_uses_the_decrypted_password(self):
        head = {"Authorization": f"Bearer {self.signed_up()}"}
        call("PUT", "/settings/email", headers=head, body={
            "smtp_host": "smtp.acc.example", "smtp_port": 587, "smtp_user": "me", "smtp_password": "app-pass"})
        with mock.patch.object(main, "send_smtp") as send:
            self.assertEqual(call("POST", "/notify/report", headers=head).status_code, 200)
        self.assertEqual(send.call_args[0][0]["smtp_password"], "app-pass")

    def test_old_plain_values_are_encrypted_at_startup(self):
        self.signed_up()
        uid = self.user()["id"]
        run("UPDATE users SET google_refresh_token = 'plain-token' WHERE id = ?", (uid,))
        database.init_db()
        saved = self.user()["google_refresh_token"]
        self.assertTrue(saved.startswith(vault.PREFIX))
        database.init_db()
        self.assertEqual(self.user()["google_refresh_token"], saved)
        user = auth.get_current_user(f"Bearer {auth.create_token(uid, 1)}")
        self.assertEqual(user["google_refresh_token"], "plain-token")

    def test_key_change(self):
        old = vault.encrypt("secret")
        new = vault._fernet("new-key")
        self.signed_up()
        run("UPDATE users SET google_refresh_token = ? WHERE email = 'ann@acc.example'", (old,))
        with mock.patch.object(vault, "_KEYS", [new, *vault._KEYS]), \
                mock.patch.object(vault, "_ALL", vault.MultiFernet([new, *vault._KEYS])):
            database.init_db()
            changed = self.user()["google_refresh_token"]
            self.assertNotEqual(changed, old)
            self.assertEqual(vault.decrypt(changed), "secret")
        with self.assertLogs("mylife", "ERROR"):
            self.assertIsNone(vault.decrypt(changed))

    def test_live_site_refuses_the_public_secret(self):
        with mock.patch.object(vault, "APP_SECRET", "change-me-in-production"):
            with mock.patch.dict("os.environ", {"FRONTEND_URL": "https://site.example"}):
                self.assertRaises(RuntimeError, vault.require_private_secret)
            with mock.patch.dict("os.environ", {"FRONTEND_URL": "http://localhost:3000", "DATABASE_URL": ""}):
                vault.require_private_secret()


if __name__ == "__main__":
    unittest.main()
