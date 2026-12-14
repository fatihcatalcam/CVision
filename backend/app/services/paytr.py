"""
PayTR iFrame API: the token request and the callback signature.

https://dev.paytr.com/en/iframe-api/iframe-api-1-adim (token)
https://dev.paytr.com/en/iframe-api/iframe-api-2-adim (callback)

Both signatures are base64(HMAC-SHA256(merchant_key, ...)). The merchant key and
salt only ever go into the HMAC; PayTR's own Node sample also posts them in the
form body, which would hand our secrets to anyone logging that request.
"""

import base64
import hashlib
import hmac
import json
import logging

import httpx

from app.config import settings

logger = logging.getLogger("cvision.paytr")

TOKEN_URL = "https://www.paytr.com/odeme/api/get-token"


class PaytrError(Exception):
    """PayTR would not issue a payment token."""


def _sign(message: str) -> str:
    digest = hmac.new(
        settings.PAYTR_MERCHANT_KEY.encode(), message.encode(), hashlib.sha256
    ).digest()
    return base64.b64encode(digest).decode()


def basket(name: str, amount: int) -> str:
    """One line, quantity one, price as "29.99", base64 of the JSON PayTR wants."""
    line = [[name, f"{amount // 100}.{amount % 100:02d}", 1]]
    return base64.b64encode(json.dumps(line, ensure_ascii=False).encode()).decode()


def token_fields(
    *, merchant_oid: str, email: str, amount: int, name: str, user_ip: str,
    user_name: str, ok_url: str, fail_url: str, lang: str,
) -> dict[str, str]:
    """Everything the get-token POST carries, signed."""
    fields = {
        "merchant_id": settings.PAYTR_MERCHANT_ID,
        "user_ip": user_ip,
        "merchant_oid": merchant_oid,
        "email": email,
        "payment_amount": str(amount),
        "user_basket": basket(name, amount),
        # One-off credit packs: no instalments, which also keeps the amount
        # collected equal to the amount asked for.
        "no_installment": "1",
        "max_installment": "0",
        "currency": "TL",
        "test_mode": "1" if settings.PAYTR_TEST_MODE else "0",
        "user_name": user_name[:60],
        # PayTR refuses these empty, whatever its own samples do. Nothing is
        # shipped and we collect neither, so say that rather than invent one.
        "user_address": "Dijital hizmet, teslimat adresi yok",
        "user_phone": "00000000000",
        "merchant_ok_url": ok_url,
        "merchant_fail_url": fail_url,
        "debug_on": "1" if settings.PAYTR_TEST_MODE else "0",
        "timeout_limit": "30",
        "lang": lang,
    }
    fields["paytr_token"] = _sign(
        fields["merchant_id"] + fields["user_ip"] + fields["merchant_oid"] + fields["email"]
        + fields["payment_amount"] + fields["user_basket"] + fields["no_installment"]
        + fields["max_installment"] + fields["currency"] + fields["test_mode"]
        + settings.PAYTR_MERCHANT_SALT
    )
    return fields


def request_token(fields: dict[str, str]) -> str:
    """The iframe token for one payment, or PaytrError."""
    try:
        with httpx.Client(timeout=20) as client:
            resp = client.post(TOKEN_URL, data=fields)
            resp.raise_for_status()
            data = resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise PaytrError(f"could not reach PayTR: {exc}") from exc

    if data.get("status") != "success" or not data.get("token"):
        raise PaytrError(str(data.get("reason") or data))
    return data["token"]


def callback_is_genuine(merchant_oid: str, status: str, total_amount: str, received: str) -> bool:
    """The callback was signed with our merchant key, i.e. it came from PayTR."""
    expected = _sign(merchant_oid + settings.PAYTR_MERCHANT_SALT + status + total_amount)
    return hmac.compare_digest(expected, received)
