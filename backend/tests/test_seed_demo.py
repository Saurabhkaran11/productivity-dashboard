"""The demo account must work, fill every feature and stay off live databases."""
import os
import unittest
from unittest import mock

from support import TMP, database, main

import accounts
import seed_demo
from fastapi import BackgroundTasks
from models import LoginRequest


class SeedDemoTests(unittest.TestCase):
    def setUp(self):
        patcher = mock.patch.object(database, "DB_PATH", os.path.join(TMP, f"{self.id()}.db"))
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_login_works_and_every_feature_has_data(self):
        user = {"id": seed_demo.seed()}
        login = accounts.login(LoginRequest(email=seed_demo.DEMO_EMAIL, password=seed_demo.DEMO_PASSWORD), BackgroundTasks())
        self.assertEqual(login["user"]["email"], seed_demo.DEMO_EMAIL)

        summary = main.get_summary(user)
        self.assertGreater(summary["total_spending"], 0)
        self.assertGreater(summary["pending_todos"], 0)
        self.assertGreater(summary["completed_todos"], 0)

        counts = [
            len(main.get_spending(period=p, category=None, start_date=None, end_date=None, user=user))
            for p in ("daily", "weekly", "monthly", "yearly")
        ]
        self.assertGreater(counts[0], 0)
        self.assertGreaterEqual(counts[3], counts[2])

    def test_rerun_resets_demo_and_keeps_other_accounts(self):
        user_id = seed_demo.seed()
        conn = database.get_db()
        c = conn.cursor()
        c.execute("DELETE FROM todos WHERE user_id = ?", (user_id + 1,))
        c.execute("INSERT INTO todos (user_id, title) VALUES (?, 'mine')", (user_id + 1,))
        c.execute("INSERT INTO todos (user_id, title) VALUES (?, 'extra')", (user_id,))
        conn.commit()
        self.assertEqual(seed_demo.seed(), user_id)
        c.execute(
            "SELECT user_id, COUNT(*) AS n FROM todos WHERE user_id IN (?, ?) GROUP BY user_id", (user_id, user_id + 1)
        )
        rows = c.fetchall()
        conn.close()
        self.assertEqual({r["user_id"]: r["n"] for r in rows}, {user_id: len(seed_demo.TODOS), user_id + 1: 1})

    def test_refuses_a_live_database(self):
        with mock.patch.object(database, "DATABASE_URL", "postgresql://live"), \
                mock.patch("sys.argv", ["seed_demo.py"]), mock.patch.object(seed_demo, "seed") as seed:
            with self.assertRaises(SystemExit):
                seed_demo.main()
            seed.assert_not_called()


if __name__ == "__main__":
    unittest.main()
