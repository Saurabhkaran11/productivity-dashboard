"""Spending period filters, and the indexes behind the per-user queries."""
import os
import unittest
from datetime import date, datetime, timedelta, timezone

from support import TMP, database, main


class PeriodBoundsTests(unittest.TestCase):
    def test_calendar_periods(self):
        day = date(2026, 12, 23)  # a Wednesday
        self.assertEqual(main._period_bounds("daily", day), ("2026-12-23", "2026-12-23"))
        self.assertEqual(main._period_bounds("weekly", day), ("2026-12-21", "2026-12-27"))
        self.assertEqual(main._period_bounds("monthly", day), ("2026-12-01", "2026-12-31"))
        self.assertEqual(main._period_bounds("yearly", day), ("2026-01-01", "2026-12-31"))

    def test_leap_february(self):
        self.assertEqual(main._period_bounds("monthly", date(2028, 2, 10)), ("2028-02-01", "2028-02-29"))


class SpendingTests(unittest.TestCase):
    def setUp(self):
        self._db_path = database.DB_PATH
        database.DB_PATH = os.path.join(TMP, f"{self.id()}.db")
        database.init_db()
        self.today = datetime.now(timezone.utc).date()
        conn = database.get_db()
        # PostgreSQL runs share one database, so clear what other tests left.
        conn.cursor().execute("DELETE FROM spending WHERE user_id IN (1, 2)")
        for user_id, day in ((1, self.today), (1, self.today - timedelta(days=800)), (2, self.today)):
            conn.cursor().execute(
                "INSERT INTO spending (user_id, amount, category, date) VALUES (?, 5, 'Food', ?)",
                (user_id, day.isoformat()),
            )
        conn.commit()
        conn.close()

    def tearDown(self):
        database.DB_PATH = self._db_path

    def get(self, period="daily", start=None, end=None):
        return main.get_spending(period=period, category=None, start_date=start, end_date=end, user={"id": 1})

    def test_each_period_excludes_old_entries_and_other_users(self):
        for period in ("daily", "weekly", "monthly", "yearly"):
            with self.subTest(period=period):
                self.assertEqual([r["date"] for r in self.get(period)], [self.today.isoformat()])

    def test_explicit_dates_override_the_period(self):
        self.assertEqual(len(self.get(start="2000-01-01")), 2)

    @unittest.skipIf(database.DATABASE_URL, "PostgreSQL scans tiny tables whether or not an index exists")
    def test_user_queries_use_an_index(self):
        database.init_db()  # must be safe to run on every start
        conn = database.get_db()
        plan = conn.execute("EXPLAIN QUERY PLAN SELECT * FROM spending WHERE user_id = 1").fetchall()
        conn.close()
        self.assertIn("idx_spending_user_date", plan[0]["detail"])


if __name__ == "__main__":
    unittest.main()
