"""Create (or reset) a demo account filled with sample data, for local use.

    python seed_demo.py

Dates are relative to today, so every chart and period filter has data. Running
it again resets the demo account and leaves other accounts alone. The login is
published in the README, so this refuses to run against a database set through
DATABASE_URL unless you pass --force.
"""
import argparse
import sys
from datetime import datetime, timedelta, timezone

import database
from auth import hash_password

DEMO_NAME = "Demo User"
DEMO_EMAIL = "demo@example.com"
DEMO_PASSWORD = "demo-mylife"

# (days ago, amount, category, description)
SPENDING = [
    (0, 6.50, "Food", "Coffee and a bagel"),
    (0, 18.20, "Food", "Lunch with a colleague"),
    (0, 3.00, "Transport", "Bus fare"),
    (1, 64.35, "Food", "Weekly groceries"),
    (2, 15.99, "Entertainment", "Streaming subscription"),
    (3, 42.00, "Health", "Gym membership"),
    (4, 29.90, "Shopping", "Desk lamp"),
    (6, 11.75, "Transport", "Ride home"),
    (9, 120.00, "Bills", "Electricity"),
    (12, 58.10, "Food", "Weekly groceries"),
    (15, 35.00, "Education", "Online course"),
    (19, 74.50, "Shopping", "Running shoes"),
    (24, 60.00, "Bills", "Internet"),
    (33, 22.40, "Entertainment", "Cinema"),
    (47, 88.00, "Health", "Dentist"),
    (70, 210.00, "Transport", "Train tickets"),
    (110, 49.99, "Education", "Textbook"),
    (200, 340.00, "Other", "Weekend trip"),
]

# (title, description, completed, priority, due in days)
TODOS = [
    ("Finish project report", "Add the charts and a summary", 0, "high", 0),
    ("Book dentist appointment", None, 0, "medium", 3),
    ("Renew passport", "Photos are in the top drawer", 0, "high", 14),
    ("Water the plants", None, 0, "low", 1),
    ("Plan weekend hike", "Check the weather first", 0, "low", 4),
    ("Pay electricity bill", None, 1, "high", -9),
    ("Send meeting notes", None, 1, "medium", -1),
    ("Update resume", "Add the latest project", 1, "medium", -3),
]

# (days ago, task, project, hours, notes)
WORK = [
    (0, "Dashboard charts", "MyLife", 2.5, "Pie and area charts"),
    (0, "Code review", "Client site", 1.0, None),
    (1, "API endpoints", "MyLife", 4.0, "Work log and schedule"),
    (2, "Landing page", "Client site", 3.5, None),
    (3, "Bug fixes", "MyLife", 2.0, "Date handling"),
    (4, "Planning", "Client site", 1.5, "Next sprint"),
    (7, "Database design", "MyLife", 5.0, None),
    (10, "Design review", "Client site", 2.0, None),
    (14, "Project setup", "MyLife", 3.0, None),
]

# (days from today, title, start, end, recurring, notes)
SCHEDULE = [
    (0, "Morning run", "07:00", "07:45", 1, "Easy pace"),
    (0, "Deep work", "09:00", "11:30", 1, "Phone on silent"),
    (0, "Team stand-up", "11:30", "11:45", 1, None),
    (0, "Lunch", "12:30", "13:15", 0, None),
    (0, "Client call", "15:00", "16:00", 0, "Share the new mock-ups"),
    (1, "Deep work", "09:00", "11:30", 1, None),
    (1, "Dentist", "14:00", "14:45", 0, None),
    (2, "Study session", "18:00", "19:30", 0, "Online course"),
]


def seed(today=None):
    """Create or reset the demo account and return its user id."""
    # The frontend saves dates in UTC, so "today" has to be the UTC day.
    today = today or datetime.now(timezone.utc).date()

    def day(offset):
        return (today + timedelta(days=offset)).isoformat()

    database.init_db()
    conn = database.get_db()
    c = conn.cursor()
    c.execute("SELECT id FROM users WHERE email = ?", (DEMO_EMAIL,))
    row = c.fetchone()
    if row:
        user_id = row["id"]
        c.execute(
            "UPDATE users SET name = ?, password_hash = ?, email_verified = 1 WHERE id = ?",
            (DEMO_NAME, hash_password(DEMO_PASSWORD), user_id),
        )
        for table in ("spending", "todos", "work_log", "schedule", "user_settings"):
            c.execute(f"DELETE FROM {table} WHERE user_id = ?", (user_id,))
    else:
        c.execute(
            "INSERT INTO users (name, email, password_hash, email_verified) VALUES (?, ?, ?, 1)",
            (DEMO_NAME, DEMO_EMAIL, hash_password(DEMO_PASSWORD)),
        )
        user_id = c.lastrowid

    for ago, amount, category, description in SPENDING:
        c.execute(
            "INSERT INTO spending (user_id, amount, category, description, date) VALUES (?, ?, ?, ?, ?)",
            (user_id, amount, category, description, day(-ago)),
        )
    for title, description, completed, priority, due in TODOS:
        c.execute(
            "INSERT INTO todos (user_id, title, description, completed, priority, due_date) VALUES (?, ?, ?, ?, ?, ?)",
            (user_id, title, description, completed, priority, day(due)),
        )
    for ago, task, project, hours, notes in WORK:
        c.execute(
            "INSERT INTO work_log (user_id, task, project, hours, date, notes) VALUES (?, ?, ?, ?, ?, ?)",
            (user_id, task, project, hours, day(-ago), notes),
        )
    for ahead, title, start, end, recurring, notes in SCHEDULE:
        c.execute(
            "INSERT INTO schedule (user_id, title, start_time, end_time, date, recurring, notes) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (user_id, title, start, end, day(ahead), recurring, notes),
        )
    conn.commit()
    conn.close()
    return user_id


def main():
    parser = argparse.ArgumentParser(description="Create or reset the local demo account.")
    parser.add_argument("--force", action="store_true", help="allow running against DATABASE_URL")
    args = parser.parse_args()
    if database.DATABASE_URL and not args.force:
        sys.exit("DATABASE_URL is set. The demo login is public, so it should not exist on a live site. "
                 "Use --force only for a private test database.")
    seed()
    print(f"Demo account ready. Email: {DEMO_EMAIL}  Password: {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
