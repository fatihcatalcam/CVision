"""The editor quotes CV_FIX_COST before anyone pays; it must be the server's price."""

from pathlib import Path

from app.config import settings


def test_the_frontend_and_the_server_quote_the_same_fix_price():
    source = (
        Path(__file__).resolve().parents[2] / "frontend" / "src" / "constants" / "credits.ts"
    ).read_text(encoding="utf-8")

    assert f"export const CV_FIX_COST = {settings.CREDIT_CV_FIX};" in source
