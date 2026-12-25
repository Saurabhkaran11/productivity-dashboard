"""Browser traffic: daily totals per browser, device and page.

Only counters are stored. No account, IP address or raw User-Agent is saved, so
the numbers cannot be traced back to a person.
"""
import re
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Header, Query
from pydantic import BaseModel

from auth import get_admin_user
from database import get_db
from rate_limit import rate_limit

router = APIRouter()

# First match wins. Most browsers also claim to be Chrome or Safari, so the
# specific names must come before those two.
BROWSERS = [
    ("Edge", r"Edg(e|A|iOS)?/"),
    ("Opera", r"OPR/|Opera|OPT/"),
    ("Samsung Internet", r"SamsungBrowser/"),
    ("Firefox", r"Firefox/|FxiOS/"),
    ("Chrome", r"Chrome/|CriOS/|Chromium/"),
    ("Safari", r"Version/.*Safari/"),
]
BOTS = re.compile(r"bot\b|crawl|spider|slurp|preview|monitor|curl/|python-", re.I)


class PageView(BaseModel):
    page: Literal[
        "login", "dashboard", "spending", "todos", "work",
        "schedule", "google", "export", "settings", "traffic",
    ]
    new_visit: bool = False


def browser_name(user_agent: str) -> str:
    return next((name for name, pattern in BROWSERS if re.search(pattern, user_agent)), "Other")


def device_type(user_agent: str) -> str:
    # iPads ask for desktop pages by default and then look like a Mac.
    if re.search(r"iPad|Tablet|Android(?!.*Mobile)", user_agent):
        return "Tablet"
    if re.search(r"Mobi|iPhone|iPod", user_agent):
        return "Phone"
    return "Desktop"


def _today():
    return datetime.now(timezone.utc).date()


@router.post("/traffic", status_code=204)
def record_view(
    view: PageView,
    user_agent: str = Header(default=""),
    _=Depends(rate_limit(limit=240, window=60, scope="traffic")),
):
    if not user_agent or BOTS.search(user_agent):
        return
    conn = get_db()
    try:
        conn.cursor().execute(
            "INSERT INTO traffic (day, browser, device, page, visits, views) VALUES (?, ?, ?, ?, ?, 1) "
            "ON CONFLICT (day, browser, device, page) DO UPDATE SET "
            "visits = traffic.visits + excluded.visits, views = traffic.views + 1",
            (_today().isoformat(), browser_name(user_agent), device_type(user_agent), view.page, int(view.new_visit)),
        )
        conn.commit()
    finally:
        conn.close()


@router.get("/admin/traffic")
def get_traffic(days: int = Query(30, ge=1, le=365), _: dict = Depends(get_admin_user)):
    end = _today()
    start = (end - timedelta(days=days - 1)).isoformat()
    conn = get_db()
    try:
        c = conn.cursor()

        def rows(query):
            c.execute(query, (start,))
            return [dict(row) for row in c.fetchall()]

        totals = (
            "SELECT {0} AS name, SUM(visits) AS visits, SUM(views) AS views, MAX(day) AS last_seen "
            "FROM traffic WHERE day >= ? GROUP BY {0} ORDER BY {1} DESC, {0}"
        )
        return {
            "days": days,
            "start": start,
            "end": end.isoformat(),
            "by_day": rows(
                "SELECT day, browser, SUM(visits) AS visits FROM traffic "
                "WHERE day >= ? GROUP BY day, browser ORDER BY day"
            ),
            "by_browser": rows(totals.format("browser", "SUM(visits)")),
            "by_device": rows(totals.format("device", "SUM(visits)")),
            "by_page": rows(totals.format("page", "SUM(views)")),
        }
    finally:
        conn.close()
