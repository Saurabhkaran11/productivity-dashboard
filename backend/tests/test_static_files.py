"""The SPA catch-all must only ever serve files from the frontend build."""
import os
import unittest

from support import DIST, TMP, main


class StaticFileTests(unittest.TestCase):
    def test_serves_files_inside_the_build(self):
        served = main.spa_fallback("icon.svg").path
        self.assertEqual(served, os.path.join(DIST, "icon.svg"))

    def test_unknown_routes_get_the_app(self):
        self.assertTrue(main.spa_fallback("settings").path.endswith("index.html"))

    def test_never_serves_files_outside_the_build(self):
        outside = os.path.join(TMP, "secret.txt")
        for path in ("../secret.txt", "assets/../../secret.txt", outside, "/etc/hosts", "link.txt", "a\0b"):
            with self.subTest(path=path):
                self.assertTrue(main.spa_fallback(path).path.endswith("index.html"))


if __name__ == "__main__":
    unittest.main()
