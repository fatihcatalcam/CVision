# -*- coding: utf-8 -*-
"""The opening credits go to the first account opened in a browser, not every one.

One person opened four Gmail accounts and took the free analysis four times.
The site now keeps a random id in the browser and sends it with every request.
The first account opened with that id gets the opening credits; later accounts
opened from the same browser start at zero and can buy credits like anyone else.
A browser that sends no id, or a broken one, is treated as new: the rule only
ever withholds credits on evidence, never for its absence.
"""

import pytest

from app.config import settings
from app.models.user import User
from app.services import email_service

PASSWORD = "Passw0rd!"
BROWSER = "3f2b9c1e-7a44-4b0e-9d1a-5c6e8f0a1b2c"
OTHER_BROWSER = "a1b2c3d4-0000-4111-8222-933344445555"


@pytest.fixture
def outbox(monkeypatch):
    sent: list[dict] = []
    monkeypatch.setattr(settings, "RESEND_API_KEY", "test-key")
    monkeypatch.setattr(email_service.resend.Emails, "send", lambda payload: sent.append(payload))
    return sent


def _user(db_session, email) -> User:
    db_session.expire_all()
    return db_session.query(User).filter(User.email == email).one()


def _open_by_code(client, db_session, email, browser=None, **extra):
    """Sign up with a password and enter the mailed code, from one browser."""
    headers = {"X-Device-Id": browser} if browser else {}
    client.post(
        "/auth/register",
        json={"full_name": "Deniz Yılmaz", "email": email, "password": PASSWORD, "language": "tr", **extra},
        headers=headers,
    )
    code = _user(db_session, email).verify_code
    resp = client.post("/auth/verify-email", json={"email": email, "code": code}, headers=headers)
    assert resp.status_code == 200
    return _user(db_session, email)


def _google_says(monkeypatch, email, sub):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-client")

    class _Resp:
        status_code = 200

        @staticmethod
        def json():
            return {"email": email, "sub": sub, "email_verified": True, "name": "Deniz"}

    import requests

    monkeypatch.setattr(requests, "get", lambda *a, **k: _Resp())


def test_the_first_account_in_a_browser_gets_the_opening_credits(client, db_session, outbox):
    user = _open_by_code(client, db_session, "first@test.com", BROWSER)

    assert user.credits == settings.CREDIT_SIGNUP
    assert user.signup_device_id == BROWSER


def test_a_second_account_from_the_same_browser_starts_at_zero(client, db_session, outbox):
    _open_by_code(client, db_session, "first@test.com", BROWSER)

    second = _open_by_code(client, db_session, "second@test.com", BROWSER)

    assert second.credits == 0
    # Still a working, verified account: it just has to buy its credits.
    assert second.email_verified_at is not None
    assert second.signup_device_id == BROWSER


def test_another_browser_still_gets_the_opening_credits(client, db_session, outbox):
    _open_by_code(client, db_session, "first@test.com", BROWSER)

    other = _open_by_code(client, db_session, "other@test.com", OTHER_BROWSER)

    assert other.credits == settings.CREDIT_SIGNUP


def test_a_browser_that_sends_no_id_is_treated_as_new(client, db_session, outbox):
    # Storage blocked, or an old tab from before this change: no evidence, no penalty.
    _open_by_code(client, db_session, "first@test.com")

    second = _open_by_code(client, db_session, "second@test.com")

    assert second.credits == settings.CREDIT_SIGNUP


@pytest.mark.parametrize("bad", ["short", "x" * 65, "not an id!", "<script>"])
def test_a_malformed_id_is_ignored(client, db_session, outbox, bad):
    _open_by_code(client, db_session, "first@test.com", bad)

    second = _open_by_code(client, db_session, "second@test.com", bad)

    assert second.credits == settings.CREDIT_SIGNUP
    assert second.signup_device_id is None


def test_a_google_signup_from_the_same_browser_starts_at_zero(client, db_session, outbox, monkeypatch):
    _open_by_code(client, db_session, "first@test.com", BROWSER)
    _google_says(monkeypatch, "gmail@test.com", "google-456")

    resp = client.post(
        "/auth/google",
        json={"access_token": "x" * 30, "full_name": "Deniz Yılmaz"},
        headers={"X-Device-Id": BROWSER},
    )

    assert resp.status_code == 200
    assert _user(db_session, "gmail@test.com").credits == 0


def test_opening_the_account_by_password_reset_follows_the_same_rule(client, db_session, outbox):
    _open_by_code(client, db_session, "first@test.com", BROWSER)
    headers = {"X-Device-Id": BROWSER}
    client.post(
        "/auth/register",
        json={"full_name": "Deniz", "email": "reset@test.com", "password": PASSWORD, "language": "tr"},
        headers=headers,
    )
    client.post("/auth/forgot-password", json={"email": "reset@test.com"}, headers=headers)
    code = _user(db_session, "reset@test.com").reset_code

    resp = client.post(
        "/auth/reset-password",
        json={"email": "reset@test.com", "code": code, "new_password": "N3wPassword"},
        headers=headers,
    )

    assert resp.status_code == 200
    assert _user(db_session, "reset@test.com").credits == 0


def test_inviting_yourself_from_the_same_browser_pays_nothing(client, db_session, outbox):
    from app.services.referral_service import ReferralService

    inviter = _open_by_code(client, db_session, "first@test.com", BROWSER)
    code = ReferralService.get_or_create_code(db_session, inviter)
    invitee = _open_by_code(client, db_session, "second@test.com", BROWSER, referral_code=code)
    assert invitee.referred_by_id == inviter.id
    before = inviter.credits

    paid = ReferralService.reward_inviter(db_session, invitee)

    assert paid is False
    assert _user(db_session, "first@test.com").credits == before


def test_a_real_invite_from_another_browser_is_still_paid(client, db_session, outbox):
    from app.services.referral_service import ReferralService

    inviter = _open_by_code(client, db_session, "first@test.com", BROWSER)
    code = ReferralService.get_or_create_code(db_session, inviter)
    invitee = _open_by_code(client, db_session, "friend@test.com", OTHER_BROWSER, referral_code=code)
    before = inviter.credits

    paid = ReferralService.reward_inviter(db_session, invitee)

    assert paid is True
    assert _user(db_session, "first@test.com").credits == before + settings.CREDIT_REFERRAL
