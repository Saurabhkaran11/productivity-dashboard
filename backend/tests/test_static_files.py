"""The SPA catch-all must only ever serve files from the frontend build."""
import os
import sys
import tempfile
import unittest

_TMP = tempfile.TemporaryDirectory()
_DIST = os.path.join(_TMP.name, "dist")
os.makedirs(os.path.join(_DIST, "assets"))
for name, text in (("dist/index.html", "app"), ("dist/icon.svg", "icon"), ("secret.txt", "secret")):
    with open(os.path.join(_TMP.name, name), "w") as f:
        f.write(text)
os.symlink(os.path.join(_TMP.name, "secret.txt"), os.path.join(_DIST, "link.txt"))

os.environ["FRONTEND_DIST"] = _DIST
os.environ["MYLIFE_DB"] = os.path.join(_TMP.name, "test.db")
os.environ["DATABASE_URL"] = ""
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import main  # noqa: E402


class StaticFileTests(unittest.TestCase):
    def test_serves_files_inside_the_build(self):
        served = main.spa_fallback("icon.svg").path
        self.assertEqual(served, os.path.realpath(os.path.join(_DIST, "icon.svg")))

    def test_unknown_routes_get_the_app(self):
        self.assertTrue(main.spa_fallback("settings").path.endswith("index.html"))

    def test_never_serves_files_outside_the_build(self):
        outside = os.path.join(_TMP.name, "secret.txt")
        for path in ("../secret.txt", "assets/../../secret.txt", outside, "/etc/hosts", "link.txt", "a\0b"):
            with self.subTest(path=path):
                self.assertTrue(main.spa_fallback(path).path.endswith("index.html"))


if __name__ == "__main__":
    unittest.main()
