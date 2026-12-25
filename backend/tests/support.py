"""Shared setup. main reads its settings at import time, so import it from here."""
import asyncio
import json
import os
import sys
import tempfile

_TMP = tempfile.TemporaryDirectory()
TMP = os.path.realpath(_TMP.name)
DIST = os.path.join(TMP, "dist")
os.makedirs(os.path.join(DIST, "assets"))
for _name, _text in (("dist/index.html", "app"), ("dist/icon.svg", "icon"), ("secret.txt", "secret")):
    with open(os.path.join(TMP, _name), "w") as _f:
        _f.write(_text)
os.symlink(os.path.join(TMP, "secret.txt"), os.path.join(DIST, "link.txt"))

os.environ["FRONTEND_DIST"] = DIST
os.environ["MYLIFE_DB"] = os.path.join(TMP, "test.db")
# TEST_DATABASE_URL runs the same tests on a throwaway PostgreSQL database.
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "")
os.environ["APP_SECRET"] = "only-for-tests"
os.environ["MAIL_HOST"] = os.environ["ENCRYPTION_KEY"] = os.environ["FRONTEND_URL"] = ""
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import database  # noqa: E402,F401
import main  # noqa: E402,F401


class Reply:
    def __init__(self, status_code, headers, body):
        self.status_code, self.headers, self.text = status_code, headers, body.decode()

    def json(self):
        return json.loads(self.text)


def call(method, url, body=None, headers=None):
    """Send one request through the whole app, and wait for its background work."""
    path, _, query = url.partition("?")
    data = json.dumps(body).encode() if body is not None else b""
    head = {"content-type": "application/json", **(headers or {})}
    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": method, "scheme": "http",
        "path": path, "raw_path": path.encode(), "query_string": query.encode(), "root_path": "",
        "headers": [(k.lower().encode(), v.encode()) for k, v in head.items()],
        "client": ("127.0.0.1", 1), "server": ("test", 80),
    }
    sent = []

    async def receive():
        return {"type": "http.request", "body": data, "more_body": False}

    async def send(message):
        sent.append(message)

    asyncio.run(main.app(scope, receive, send))
    start = next(m for m in sent if m["type"] == "http.response.start")
    return Reply(
        start["status"], {k.decode(): v.decode() for k, v in start["headers"]},
        b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body"),
    )
