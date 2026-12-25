"""Browser traffic: detection, counting without personal data, and admin-only access."""
import unittest
from unittest import mock

from support import database, main  # noqa: F401
from fastapi import HTTPException

import auth
import traffic

MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)"
WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)"
AGENTS = {
    f"{WIN} Chrome/140.0.0.0 Safari/537.36": ("Chrome", "Desktop"),
    f"{WIN} Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0": ("Edge", "Desktop"),
    f"{WIN} Chrome/140.0.0.0 Safari/537.36 OPR/120.0.0.0": ("Opera", "Desktop"),
    f"{MAC} Version/26.0 Safari/605.1.15": ("Safari", "Desktop"),
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0": ("Firefox", "Desktop"),
    f"{IPHONE} Version/18.0 Mobile/15E148 Safari/604.1": ("Safari", "Phone"),
    f"{IPHONE} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1": ("Chrome", "Phone"),
    f"{IPHONE} FxiOS/140.0 Mobile/15E148 Safari/605.1.15": ("Firefox", "Phone"),
    "Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) "
    "SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36": ("Samsung Internet", "Phone"),
    "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/140.0.0.0 Safari/537.36": ("Chrome", "Tablet"),
    "SomethingElse/1.0": ("Other", "Desktop"),
}
CHROME, SAFARI = list(AGENTS)[0], list(AGENTS)[3]


class TrafficTests(unittest.TestCase):
    def setUp(self):
        database.init_db()
        conn = database.get_db()
        conn.cursor().execute("DELETE FROM traffic")
        conn.commit()
        conn.close()

    def record(self, agent, page="dashboard", new_visit=False):
        traffic.record_view(traffic.PageView(page=page, new_visit=new_visit), user_agent=agent, _=None)

    def test_recognizes_browsers_and_devices(self):
        for agent, expected in AGENTS.items():
            with self.subTest(expected=expected):
                self.assertEqual((traffic.browser_name(agent), traffic.device_type(agent)), expected)

    def test_counts_visits_and_views(self):
        self.record(CHROME, "login", new_visit=True)
        self.record(CHROME)
        self.record(CHROME)
        self.record(SAFARI, new_visit=True)
        data = traffic.get_traffic(days=7, _={})
        totals = {b["name"]: (b["visits"], b["views"]) for b in data["by_browser"]}
        self.assertEqual(totals, {"Chrome": (1, 3), "Safari": (1, 1)})
        self.assertEqual(data["by_page"][0], {**data["by_page"][0], "name": "dashboard", "views": 3})
        self.assertEqual(sum(d["visits"] for d in data["by_day"]), 2)

    def test_leaves_out_days_before_the_period(self):
        conn = database.get_db()
        conn.cursor().execute("INSERT INTO traffic VALUES ('2000-01-01', 'Chrome', 'Desktop', 'dashboard', 5, 5)")
        conn.commit()
        conn.close()
        self.assertEqual(traffic.get_traffic(days=90, _={})["by_browser"], [])

    def test_ignores_bots_and_empty_agents(self):
        for agent in ("", "Mozilla/5.0 (compatible; Googlebot/2.1)", "curl/8.7.1"):
            self.record(agent, new_visit=True)
        self.assertEqual(traffic.get_traffic(days=7, _={})["by_browser"], [])

    def test_only_admins_can_read_traffic(self):
        with mock.patch.object(auth, "ADMIN_EMAILS", {"boss@example.com"}):
            self.assertTrue(auth.get_admin_user({"email": "Boss@example.com"}))
            with self.assertRaises(HTTPException) as denied:
                auth.get_admin_user({"email": "someone@example.com"})
        self.assertEqual(denied.exception.status_code, 403)
        with self.assertRaises(HTTPException):
            auth.get_admin_user({"email": ""})


if __name__ == "__main__":
    unittest.main()
