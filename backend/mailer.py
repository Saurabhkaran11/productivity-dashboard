"""Emails the app itself sends: confirmation codes and password links.

These use the site's own mail account (MAIL_*), not the SMTP settings that each
person can add for their reports.
"""
import logging
import os
import smtplib
import ssl
from email.message import EmailMessage

log = logging.getLogger("mylife")

HOST = os.environ.get("MAIL_HOST", "").strip()
PORT = int(os.environ.get("MAIL_PORT") or 587)
USER = os.environ.get("MAIL_USER", "").strip()
PASSWORD = os.environ.get("MAIL_PASSWORD", "")
FROM = os.environ.get("MAIL_FROM", "").strip() or USER
LOCAL = HOST in ("localhost", "127.0.0.1")


def configured() -> bool:
    return bool(HOST)


def check_settings():
    if HOST and not FROM:
        raise RuntimeError("MAIL_HOST is set, but MAIL_FROM is not. Add the address emails are sent from.")
    if not HOST:
        log.warning("MAIL_HOST is not set: new accounts are not verified and passwords cannot be reset.")


def _deliver(message: EmailMessage):
    if PORT == 465:
        server = smtplib.SMTP_SSL(HOST, PORT, timeout=20, context=ssl.create_default_context())
    else:
        server = smtplib.SMTP(HOST, PORT, timeout=20)
    with server:
        # A mail catcher on this computer has no certificate. Anything else must.
        if PORT != 465 and not LOCAL:
            server.starttls(context=ssl.create_default_context())
        if USER:
            server.login(USER, PASSWORD)
        server.send_message(message)


def send(to: str, subject: str, text: str) -> bool:
    """Send one email. Failures are logged without the address or the content."""
    try:
        message = EmailMessage()
        message["To"] = to
        message["From"] = FROM
        message["Subject"] = subject
        message.set_content(text)
        _deliver(message)
        return True
    except Exception as error:
        log.error("An account email could not be sent (%s).", type(error).__name__)
        return False
