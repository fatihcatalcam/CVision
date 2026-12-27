# -*- coding: utf-8 -*-
"""The dashboard says where the newest CV stands with the CV fix.

Every December buyer bought credits to fix a CV, so the dashboard reminds people
with credits or a free preview that the fix is there. To pick the right button it
needs to know whether the newest CV has no fix yet, a free preview waiting to be
unlocked, or a paid fix already.
"""

from datetime import datetime, timedelta, timezone

from app.models.analysis import AnalysisResult
from app.models.cv_fix import CvFix


def _analysed(db_session, make_user, make_cv):
    user = make_user(email="dash@test.com")
    cv = make_cv(user)
    db_session.add(AnalysisResult(cv_id=cv.id, overall_score=61.0))
    db_session.commit()
    return user, cv


def _summary(client, auth_headers, user):
    resp = client.get("/dashboard/summary", headers=auth_headers(user))
    assert resp.status_code == 200
    return resp.json()


def test_no_fix_yet(client, db_session, make_user, make_cv, auth_headers):
    user, _ = _analysed(db_session, make_user, make_cv)

    assert _summary(client, auth_headers, user)["latest_fix"] == "none"


def test_a_free_preview_waiting_to_be_unlocked(client, db_session, make_user, make_cv, auth_headers):
    user, cv = _analysed(db_session, make_user, make_cv)
    db_session.add(CvFix(cv_id=cv.id, user_id=user.id, status="ready", paid=False))
    db_session.commit()

    assert _summary(client, auth_headers, user)["latest_fix"] == "preview"


def test_a_paid_fix(client, db_session, make_user, make_cv, auth_headers):
    user, cv = _analysed(db_session, make_user, make_cv)
    db_session.add(CvFix(cv_id=cv.id, user_id=user.id, status="ready", paid=True))
    db_session.commit()

    assert _summary(client, auth_headers, user)["latest_fix"] == "paid"


def test_a_failed_fix_counts_as_none(client, db_session, make_user, make_cv, auth_headers):
    # A fix that never finished leaves nothing to open; the offer still stands.
    user, cv = _analysed(db_session, make_user, make_cv)
    db_session.add(CvFix(cv_id=cv.id, user_id=user.id, status="failed", paid=True))
    db_session.commit()

    assert _summary(client, auth_headers, user)["latest_fix"] == "none"


def test_only_the_newest_cv_counts(client, db_session, make_user, make_cv, auth_headers):
    user, old = _analysed(db_session, make_user, make_cv)
    db_session.add(CvFix(cv_id=old.id, user_id=user.id, status="ready", paid=True))
    newer = make_cv(user)
    # Explicitly later: rows written in the same second would otherwise tie.
    db_session.add(AnalysisResult(
        cv_id=newer.id, overall_score=70.0,
        created_at=datetime.now(timezone.utc) + timedelta(minutes=5),
    ))
    db_session.commit()

    assert _summary(client, auth_headers, user)["latest_fix"] == "none"


def test_without_analyses_there_is_nothing_to_fix(client, make_user, auth_headers):
    user = make_user(email="empty@test.com")

    assert _summary(client, auth_headers, user)["latest_fix"] is None
