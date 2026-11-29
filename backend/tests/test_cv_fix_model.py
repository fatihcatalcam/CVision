"""The cv_fixes table: one fix per CV, gone with its CV, included in the data export."""

import pytest
from sqlalchemy.exc import IntegrityError

from app.config import settings
from app.models.cv_fix import CvFix


def test_credit_cv_fix_price():
    assert settings.CREDIT_CV_FIX == 3


def test_cv_fix_is_deleted_with_its_cv(db_session, make_user, make_cv):
    user = make_user()
    cv = make_cv(user)
    db_session.add(CvFix(cv_id=cv.id, user_id=user.id, status="ready", document={}))
    db_session.commit()

    db_session.delete(cv)
    db_session.commit()

    assert db_session.query(CvFix).count() == 0


def test_one_fix_per_cv(db_session, make_user, make_cv):
    user = make_user()
    cv = make_cv(user)
    db_session.add(CvFix(cv_id=cv.id, user_id=user.id, status="ready", document={}))
    db_session.commit()

    db_session.add(CvFix(cv_id=cv.id, user_id=user.id, status="ready", document={}))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_new_fix_defaults(db_session, make_user, make_cv):
    user = make_user()
    cv = make_cv(user)
    fix = CvFix(cv_id=cv.id, user_id=user.id, status="processing")
    db_session.add(fix)
    db_session.commit()
    db_session.refresh(fix)

    assert fix.template == "modern"
    assert fix.answer_calls == 0


def test_export_includes_cv_fixes(client, db_session, make_user, make_cv, auth_headers):
    user = make_user()
    cv = make_cv(user, original_filename="ayse.pdf")
    doc = {"contact": {"full_name": "Örnek Aday"}}
    db_session.add(CvFix(cv_id=cv.id, user_id=user.id, status="ready", document=doc))
    db_session.commit()

    body = client.get("/auth/me/export", headers=auth_headers(user)).json()

    assert body["cv_fixes"][0]["cv_filename"] == "ayse.pdf"
    assert body["cv_fixes"][0]["document"] == doc
    assert body["cv_fixes"][0]["template"] == "modern"
