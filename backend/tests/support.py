"""Shared setup. main reads its settings at import time, so import it from here."""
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
os.environ["DATABASE_URL"] = ""
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import database  # noqa: E402,F401
import main  # noqa: E402,F401
