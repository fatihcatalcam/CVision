# -*- coding: utf-8 -*-
"""Selling credit packs through PayTR, behind a switch that stays off until the
merchant account exists.

PayTR does not hold the price or the pack the way a Lemon variant does: we send
an amount and get a token, and the callback later tells us only the order id,
the status and the amount collected. So the order has to be written down on our
side before the buyer pays - it is the only place that knows who bought what.

The callback is the only proof of payment (the OK page is not), it is signed
with the merchant key, and PayTR repeats it until it hears "OK". A second
delivery must not hand out a second pack.
"""

import base64
import hashlib
import hmac
import json

import pytest

from app.config import settings
from app.models.credit_transaction import CreditTransaction
from app.models.paytr_order import PaytrOrder
from app.services import paytr


KEY = "test-merchant-key"
SALT = "test-merchant-salt"


@pytest.fixture
def paytr_on(monkeypatch):
    monkeypatch.setattr(settings, "PAYMENT_PROVIDER", "paytr")
    monkeypatch.setattr(settings, "PAYTR_MERCHANT_ID", "123456")
    monkeypatch.setattr(settings, "PAYTR_MERCHANT_KEY", KEY)
    monkeypatch.setattr(settings, "PAYTR_MERCHANT_SALT", SALT)
    monkeypatch.setattr(settings, "PAYTR_TEST_MODE", False)
    monkeypatch.setattr(settings, "PAYTR_PACKS", "10:7999,3:2999")


@pytest.fixture
def paytr_trial(monkeypatch, paytr_on):
    """Before the switch: Lemon sells to everyone, one account tries PayTR."""
    monkeypatch.setattr(settings, "PAYMENT_PROVIDER", "lemon")
    monkeypatch.setattr(settings, "PAYTR_TEST_MODE", True)
    monkeypatch.setattr(settings, "PAYTR_TESTER_EMAILS", "Founder@paytr.test")
    monkeypatch.setattr(settings, "CREDIT_PACKS", "1001:3,1002:10")
    monkeypatch.setattr(settings, "LEMONSQUEEZY_API_KEY", "")


@pytest.fixture
def token_requests(monkeypatch):
    """Stands in for PayTR's get-token endpoint and records what was sent."""
    sent: list[dict] = []

    def fake(fields: dict) -> str:
        sent.append(fields)
        return "tok123"

    monkeypatch.setattr(paytr, "request_token", fake)
    return sent


def _sign(oid: str, status: str, total: str) -> str:
    raw = hmac.new(KEY.encode(), f"{oid}{SALT}{status}{total}".encode(), hashlib.sha256).digest()
    return base64.b64encode(raw).decode()


def _callback(client, oid: str, status: str = "success", total: str = "2999", **extra):
    form = {
        "merchant_oid": oid, "status": status, "total_amount": total,
        "hash": _sign(oid, status, total), "payment_type": "card", **extra,
    }
    return client.post("/payment/paytr/callback", data=form)


def _purchases(db, user_id):
    return (
        db.query(CreditTransaction)
        .filter(CreditTransaction.user_id == user_id, CreditTransaction.reason == "purchase")
        .all()
    )


def _checkout(client, user, auth_headers, variant_id="tr3"):
    return client.post(
        "/payment/checkout", json={"variant_id": variant_id}, headers=auth_headers(user)
    )


# ── the switch ────────────────────────────────────────────────────────────────

def test_lemon_stays_the_seller_by_default():
    assert settings.PAYMENT_PROVIDER == "lemon"


def test_paytr_packs_are_listed_with_our_own_prices(client, paytr_on):
    resp = client.get("/payment/packs")

    assert resp.json()["packs"] == [
        {"variant_id": "tr3", "credits": 3, "price": 2999, "currency": "TRY"},
        {"variant_id": "tr10", "credits": 10, "price": 7999, "currency": "TRY"},
    ]


def test_malformed_paytr_pack_entries_are_skipped(monkeypatch):
    monkeypatch.setattr(settings, "PAYTR_PACKS", "3:2999,broken,5:abc,0:100,7:0,30:19999")

    assert settings.paytr_packs == {"tr3": (3, 2999), "tr30": (30, 19999)}


def test_nothing_is_on_sale_when_paytr_is_chosen_but_not_configured(client, paytr_on, monkeypatch):
    monkeypatch.setattr(settings, "PAYTR_MERCHANT_KEY", "")

    assert client.get("/payment/packs").json()["packs"] == []


# ── opening a checkout ───────────────────────────────────────────────────────

def test_checkout_writes_the_order_down_and_returns_our_payment_page(
    client, db_session, make_user, auth_headers, paytr_on, token_requests
):
    user = make_user(email="buyer@paytr.test")

    resp = _checkout(client, user, auth_headers)

    assert resp.status_code == 200
    assert resp.json() == {"checkoutUrl": "/payment/checkout/tok123"}
    order = db_session.query(PaytrOrder).filter(PaytrOrder.user_id == user.id).one()
    assert (order.credits, order.amount, order.status) == (3, 2999, "pending")
    assert order.merchant_oid.isalnum() and len(order.merchant_oid) <= 64

    fields = token_requests[0]
    assert fields["merchant_oid"] == order.merchant_oid
    assert fields["payment_amount"] == "2999"
    assert fields["currency"] == "TL"
    assert fields["test_mode"] == "0"
    assert fields["no_installment"] == "1"
    assert fields["email"] == "buyer@paytr.test"
    assert fields["merchant_ok_url"].endswith("/payment/success")
    assert fields["merchant_fail_url"].endswith("/payment/cancel")
    basket = json.loads(base64.b64decode(fields["user_basket"]))
    assert basket == [["CVision 3 kredi", "29.99", 1]]


def test_checkout_leaves_no_required_buyer_field_empty(
    client, make_user, auth_headers, paytr_on, token_requests
):
    """PayTR refused the first real checkout: "Zorunlu alan degeri gecersiz veya
    gonderilmedi (get-token): user_address". Its samples send it empty."""
    user = make_user(email="nameless@paytr.test", full_name="")

    _checkout(client, user, auth_headers)

    fields = token_requests[0]
    for name in ("user_name", "user_address", "user_phone", "email", "user_ip"):
        assert fields[name].strip(), name
    # Not a number that could belong to someone.
    assert set(fields["user_phone"]) == {"0"}


def test_checkout_signs_the_token_request_as_paytr_documents(paytr_on):
    fields = paytr.token_fields(
        merchant_oid="CV1T1", email="a@b.co", amount=2999, name="CVision 3 kredi",
        user_ip="1.2.3.4", user_name="A B", ok_url="https://x/ok", fail_url="https://x/fail",
        lang="tr",
    )

    hash_str = (
        "123456" + "1.2.3.4" + "CV1T1" + "a@b.co" + "2999" + fields["user_basket"]
        + "1" + "0" + "TL" + "0" + SALT
    )
    expected = base64.b64encode(
        hmac.new(KEY.encode(), hash_str.encode(), hashlib.sha256).digest()
    ).decode()
    assert fields["paytr_token"] == expected
    assert "merchant_key" not in fields and "merchant_salt" not in fields


def test_checkout_uses_the_real_client_ip_behind_the_proxy(
    client, make_user, auth_headers, paytr_on, token_requests
):
    user = make_user(email="ip@paytr.test")

    client.post(
        "/payment/checkout", json={"variant_id": "tr3"}, headers={
            **auth_headers(user), "X-Forwarded-For": "88.1.2.3, 10.0.0.1",
        },
    )

    assert token_requests[0]["user_ip"] == "88.1.2.3"


def test_checkout_refuses_a_pack_we_do_not_sell(
    client, make_user, auth_headers, paytr_on, token_requests
):
    user = make_user(email="unknown@paytr.test")

    assert _checkout(client, user, auth_headers, variant_id="tr999").status_code == 400
    assert token_requests == []


def test_checkout_reports_a_failure_when_paytr_refuses(
    client, db_session, make_user, auth_headers, paytr_on, monkeypatch
):
    def refuse(fields):
        raise paytr.PaytrError("bad merchant")

    monkeypatch.setattr(paytr, "request_token", refuse)
    user = make_user(email="refused@paytr.test")

    assert _checkout(client, user, auth_headers).status_code == 502
    order = db_session.query(PaytrOrder).filter(PaytrOrder.user_id == user.id).one()
    assert order.status == "failed"


def test_the_shared_checkout_still_goes_to_lemon_while_lemon_sells(
    client, make_user, auth_headers, monkeypatch
):
    """The front end calls one endpoint; which seller answers is config."""
    monkeypatch.setattr(settings, "CREDIT_PACKS", "")
    monkeypatch.setattr(settings, "LEMONSQUEEZY_API_KEY", "test-key")
    user = make_user(email="lemon@paytr.test")

    resp = client.post("/payment/checkout", json={"variant_id": "1001"}, headers=auth_headers(user))

    # The Lemon path's own answer when no packs are configured.
    assert resp.status_code == 503


# ── trying PayTR on the live site ─────────────────────────────────────────────
# PayTR's test cards are published. While test mode is on, anyone who could
# open a PayTR checkout could hand themselves credits for nothing.

def test_the_tester_gets_paytr_for_the_pack_they_see_while_lemon_sells(
    client, db_session, make_user, auth_headers, paytr_trial, token_requests
):
    user = make_user(email="founder@paytr.test")

    resp = _checkout(client, user, auth_headers, variant_id="1001")  # a Lemon id

    assert resp.json() == {"checkoutUrl": "/payment/checkout/tok123"}
    assert token_requests[0]["test_mode"] == "1"
    order = db_session.query(PaytrOrder).filter(PaytrOrder.user_id == user.id).one()
    assert (order.credits, order.amount, order.test_mode) == (3, 2999, True)

    before = user.credits
    _callback(client, order.merchant_oid, test_mode="1")
    db_session.refresh(user)
    assert user.credits == before + 3


def test_everyone_else_stays_on_lemon_during_the_trial(
    client, make_user, auth_headers, paytr_trial, token_requests
):
    user = make_user(email="visitor@paytr.test")

    assert _checkout(client, user, auth_headers, variant_id="1001").status_code == 503  # Lemon's answer
    assert token_requests == []


def test_switching_to_paytr_with_test_mode_left_on_sells_to_nobody_but_the_tester(
    client, make_user, auth_headers, paytr_trial, token_requests, monkeypatch
):
    monkeypatch.setattr(settings, "PAYMENT_PROVIDER", "paytr")

    visitor = make_user(email="visitor2@paytr.test")
    assert _checkout(client, visitor, auth_headers).status_code == 503
    assert token_requests == []

    founder = make_user(email="founder@paytr.test")
    assert _checkout(client, founder, auth_headers).status_code == 200


def test_a_test_payment_from_anyone_but_the_tester_grants_nothing(
    client, db_session, make_user, auth_headers, paytr_on, token_requests
):
    """The store itself can be in test mode at PayTR while ours is off."""
    user = make_user(email="sneaky@paytr.test")
    _checkout(client, user, auth_headers)
    order = db_session.query(PaytrOrder).filter(PaytrOrder.user_id == user.id).one()
    before = user.credits

    resp = _callback(client, order.merchant_oid, test_mode="1")

    assert resp.text == "OK"
    db_session.refresh(user)
    db_session.refresh(order)
    assert user.credits == before
    assert order.status == "failed"


# ── getting paid ─────────────────────────────────────────────────────────────

@pytest.fixture
def pending_order(client, make_user, auth_headers, paytr_on, token_requests, db_session):
    user = make_user(email="paid@paytr.test")
    _checkout(client, user, auth_headers)
    order = db_session.query(PaytrOrder).filter(PaytrOrder.user_id == user.id).one()
    return user, order


def test_a_successful_callback_grants_the_pack_once(client, db_session, pending_order):
    user, order = pending_order
    before = user.credits

    first = _callback(client, order.merchant_oid)
    again = _callback(client, order.merchant_oid)

    assert first.status_code == 200 and first.text == "OK"
    assert again.status_code == 200 and again.text == "OK"
    db_session.refresh(user)
    db_session.refresh(order)
    assert user.credits == before + 3
    assert len(_purchases(db_session, user.id)) == 1
    assert order.status == "paid" and order.paid_at is not None


def test_a_callback_with_a_bad_hash_changes_nothing(client, db_session, pending_order):
    user, order = pending_order
    before = user.credits

    resp = client.post("/payment/paytr/callback", data={
        "merchant_oid": order.merchant_oid, "status": "success", "total_amount": "2999",
        "hash": _sign(order.merchant_oid, "success", "1"),
    })

    assert resp.status_code == 400
    db_session.refresh(user)
    db_session.refresh(order)
    assert user.credits == before and order.status == "pending"


def test_a_failed_payment_grants_nothing_and_is_acknowledged(client, db_session, pending_order):
    user, order = pending_order
    before = user.credits

    resp = _callback(client, order.merchant_oid, status="failed", total="0",
                     failed_reason_code="6", failed_reason_msg="Vazgecti")

    assert resp.text == "OK"
    db_session.refresh(user)
    db_session.refresh(order)
    assert user.credits == before and order.status == "failed"


def test_a_late_success_after_a_failure_still_grants(client, db_session, pending_order):
    """PayTR settles an order once; if a failure and then a success ever arrive,
    the money was taken, so the pack is owed."""
    user, order = pending_order
    before = user.credits

    _callback(client, order.merchant_oid, status="failed", total="0")
    _callback(client, order.merchant_oid)

    db_session.refresh(user)
    assert user.credits == before + 3


def test_less_money_than_the_pack_costs_grants_nothing(client, db_session, pending_order):
    user, order = pending_order
    before = user.credits

    resp = _callback(client, order.merchant_oid, total="100")

    assert resp.text == "OK"
    db_session.refresh(user)
    db_session.refresh(order)
    assert user.credits == before and order.status == "underpaid"


def test_an_unknown_order_is_acknowledged_so_paytr_stops_retrying(client, paytr_on):
    resp = _callback(client, "NOSUCHORDER")

    assert resp.status_code == 200 and resp.text == "OK"


def test_the_callback_refuses_when_paytr_is_not_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "PAYTR_MERCHANT_KEY", "")

    resp = client.post("/payment/paytr/callback", data={
        "merchant_oid": "X", "status": "success", "total_amount": "1", "hash": "x",
    })

    assert resp.status_code == 503


def test_pricing_markdown_names_the_seller_in_use(client, paytr_on):
    text = client.get("/payment/pricing.md").text

    assert "PayTR" in text and "Lemon" not in text
    assert "| 3 | 29.99 TRY |" in text
