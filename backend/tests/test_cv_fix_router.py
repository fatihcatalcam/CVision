"""/cv-fix: charging, refunds, the report unlock, double clicks, editing, answers."""

from datetime import datetime, timedelta, timezone

import pytest

from app.config import settings
from app.models.analysis import AnalysisResult
from app.models.credit_transaction import CreditTransaction
from app.models.cv_fix import CvFix
from app.services.credit_service import CreditService
from app.services.cv_fix_schema import (
    Contact,
    CvFixOutput,
    ExperienceItem,
    FixCard,
    ResumeDocument,
    SkillGroup,
)
from app.utils.hashids import encode_id

CV_TEXT = """AYŞE YILMAZ
İSTANBUL
Deneyim
ÖRNEK TEKNOLOJİ A.Ş. — Pazarlama Uzmanı (03/2022 - Günümüz)
- Stok takibi yaptım
- Kampanya bütçesini %20 verimle yönettim
Eğitim
Beceriler: Excel, Google Analytics
"""


def make_doc() -> ResumeDocument:
    return ResumeDocument(
        contact=Contact(full_name="Ayşe Yılmaz", headline="", email="", phone="", location="İstanbul", links=[]),
        summary="",
        experience=[ExperienceItem(
            id="exp_1", title="Pazarlama Uzmanı", company="Örnek Teknoloji A.Ş.", location="",
            start="03/2022", end="Günümüz", current=True,
            bullets=["Stok takibi yaptım", "Kampanya bütçesini %20 verimle yönettim"],
        )],
        education=[], skills=[SkillGroup(group="", items=["Excel", "Google Analytics"])],
        projects=[], languages=[], certificates=[], other=[],
    )


def make_card(**kw) -> FixCard:
    base = dict(
        id="c1", section="experience", target_path="experience[exp_1].bullets[0]",
        kind="rewrite", title="Maddeyi güçlendir", reason="Fiil zayıf",
        before="Stok takibi yaptım", after="Stok takibini düzenli olarak yürüttüm",
        question="", fields=[],
    )
    base.update(kw)
    return FixCard(**base)


def free_card() -> FixCard:
    return make_card(
        id="q1", kind="fill_free", after="",
        target_path="experience[exp_1].bullets[1]",
        before="Kampanya bütçesini %20 verimle yönettim",
        question="Bu işi tek başına mı yaptın, bir ekibin parçası mıydın?",
    )


def good_output() -> CvFixOutput:
    return CvFixOutput(document=make_doc(), cards=[make_card(), free_card()])


@pytest.fixture
def ai_on(monkeypatch):
    import app.services.ai_service as ai
    monkeypatch.setattr(ai, "is_ai_enabled", lambda: True)


@pytest.fixture
def fix_ai(monkeypatch, ai_on):
    """Replace the paid AI call; returns the list of calls made."""
    calls = []
    outputs = {"value": [good_output()]}

    def fake(cv_text, report_suggestions, domain):
        calls.append(cv_text)
        seq = outputs["value"]
        return seq[min(len(calls) - 1, len(seq) - 1)]

    monkeypatch.setattr("app.routers.cv_fix.ai_cv_fix", fake)
    calls_obj = type("Calls", (), {"calls": calls, "outputs": outputs})
    return calls_obj


@pytest.fixture
def setup(db_session, make_user, make_cv):
    def _make(balance=5, text=CV_TEXT, status="completed", email="fix@test.com"):
        user = make_user(email=email)
        if balance:
            CreditService.grant(db_session, user, balance, "grant_signup")
        cv = make_cv(user, extracted_text=text, status=status)
        analysis = AnalysisResult(
            cv_id=cv.id, is_unlocked=False,
            ai_suggestions=[{"message": "Özet yok", "rewrite_hint": ""}],
        )
        db_session.add(analysis)
        db_session.commit()
        return user, cv, analysis
    return _make


def balance(db, user):
    return CreditService.balance(db, user)


def reasons(db, user):
    rows = db.query(CreditTransaction).filter(CreditTransaction.user_id == user.id).order_by(CreditTransaction.id)
    return [r.reason for r in rows]


def post_fix(client, cv, headers):
    return client.post(f"/cv-fix/{encode_id(cv.id)}", headers=headers)


# ── buying ────────────────────────────────────────────────────────────────────

def test_fix_charges_three_and_unlocks_report(client, db_session, setup, auth_headers, fix_ai):
    user, cv, analysis = setup(balance=5)

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 201
    body = resp.json()
    assert body["status"] == "ready"
    assert [c["id"] for c in body["cards"]] == ["card_1", "card_2"]
    assert all(c["status"] == "pending" for c in body["cards"])
    assert body["template"] == "modern"
    assert body["answers_left"] == 8
    assert balance(db_session, user) == 5 - settings.CREDIT_CV_FIX
    assert reasons(db_session, user)[-1] == "spend_cv_fix"
    db_session.refresh(analysis)
    assert analysis.is_unlocked is True


def test_reopening_existing_fix_is_free(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=6)
    first = post_fix(client, cv, auth_headers(user)).json()

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 200
    assert resp.json()["id"] == first["id"]
    assert balance(db_session, user) == 3
    assert len(fix_ai.calls) == 1


def test_fix_without_credits_is_402_and_leaves_no_row(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=2)

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 402
    assert db_session.query(CvFix).count() == 0
    assert fix_ai.calls == []


def test_failed_ai_is_refunded_and_row_removed(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=3)
    fix_ai.outputs["value"] = [None]

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 502
    assert balance(db_session, user) == 3
    assert reasons(db_session, user)[-2:] == ["spend_cv_fix", "refund_failed_cv_fix"]
    assert db_session.query(CvFix).count() == 0


def test_unfaithful_document_retries_once_then_refunds(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=3)
    bad = good_output()
    bad.document.experience[0].company = "Globex Holding"
    fix_ai.outputs["value"] = [bad, bad]

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 502
    assert len(fix_ai.calls) == 2
    assert balance(db_session, user) == 3


def test_unfaithful_first_try_then_good_second_try_succeeds(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=3)
    bad = good_output()
    bad.document.experience[0].company = "Globex Holding"
    fix_ai.outputs["value"] = [bad, good_output()]

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 201
    assert balance(db_session, user) == 0


def test_long_cv_is_rejected_before_charging(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=3, text="a" * 24_001)

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 422
    assert balance(db_session, user) == 3
    assert fix_ai.calls == []


def test_incomplete_analysis_is_409(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=3, status="processing")

    assert post_fix(client, cv, auth_headers(user)).status_code == 409
    assert balance(db_session, user) == 3


def test_other_users_cv_is_refused(client, db_session, setup, make_user, auth_headers, fix_ai):
    _, cv, _ = setup(balance=3)
    stranger = make_user(email="stranger@test.com")
    CreditService.grant(db_session, stranger, 3, "grant_signup")

    resp = post_fix(client, cv, auth_headers(stranger))

    assert resp.status_code in (403, 404)
    assert balance(db_session, stranger) == 3


def test_ai_disabled_is_503_without_charge(client, db_session, setup, auth_headers, monkeypatch):
    import app.services.ai_service as ai
    monkeypatch.setattr(ai, "is_ai_enabled", lambda: False)
    user, cv, _ = setup(balance=3)

    assert post_fix(client, cv, auth_headers(user)).status_code == 503
    assert balance(db_session, user) == 3


def test_concurrent_processing_row_is_409_without_charge(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=3)
    db_session.add(CvFix(cv_id=cv.id, user_id=user.id, status="processing"))
    db_session.commit()

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 409
    assert balance(db_session, user) == 3
    assert fix_ai.calls == []


def test_stale_processing_row_is_refunded_and_retried(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=6)
    # A request that was charged and then died mid-call, 11 minutes ago.
    CreditService.spend(db_session, user, settings.CREDIT_CV_FIX, "spend_cv_fix", str(cv.id))
    stale = CvFix(cv_id=cv.id, user_id=user.id, status="processing")
    stale.created_at = datetime.now(timezone.utc) - timedelta(minutes=11)
    db_session.add(stale)
    db_session.commit()

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 201
    assert balance(db_session, user) == 6 - settings.CREDIT_CV_FIX
    assert "refund_failed_cv_fix" in reasons(db_session, user)


def test_unsafe_cards_are_dropped(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=3)
    out = good_output()
    out.cards.append(make_card(id="bad", after="Stok hatalarını %30 azalttım"))
    fix_ai.outputs["value"] = [out]

    body = post_fix(client, cv, auth_headers(user)).json()

    assert len(body["cards"]) == 2
    assert all("%30" not in c["after"] for c in body["cards"])


def test_find_fix_by_cv(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=3)
    assert client.get(f"/cv-fix/by-cv/{encode_id(cv.id)}", headers=auth_headers(user)).status_code == 404
    fix_id = post_fix(client, cv, auth_headers(user)).json()["id"]

    resp = client.get(f"/cv-fix/by-cv/{encode_id(cv.id)}", headers=auth_headers(user))

    assert resp.json() == {"id": fix_id}


# ── editing ───────────────────────────────────────────────────────────────────

def _bought(client, setup, auth_headers, email="fix@test.com"):
    user, cv, _ = setup(balance=3, email=email)
    body = post_fix(client, cv, auth_headers(user)).json()
    return user, cv, body


def test_patch_saves_document_cards_template(client, db_session, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)
    doc = body["document"]
    doc["summary"] = "Pazarlama uzmanıyım."

    resp = client.patch(
        f"/cv-fix/{body['id']}",
        json={"document": doc, "cards": [{"id": "card_1", "status": "accepted", "answer": ""}], "template": "klasik"},
        headers=auth_headers(user),
    )

    assert resp.status_code == 200
    again = client.get(f"/cv-fix/{body['id']}", headers=auth_headers(user)).json()
    assert again["document"]["summary"] == "Pazarlama uzmanıyım."
    assert again["template"] == "klasik"
    assert [c["status"] for c in again["cards"]] == ["accepted", "pending"]


def test_patch_rejects_unknown_template(client, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)

    resp = client.patch(f"/cv-fix/{body['id']}", json={"template": "renkli"}, headers=auth_headers(user))

    assert resp.status_code == 422


def test_patch_by_other_user_forbidden(client, db_session, setup, make_user, auth_headers, fix_ai):
    _, _, body = _bought(client, setup, auth_headers)
    stranger = make_user(email="other@test.com")

    resp = client.patch(f"/cv-fix/{body['id']}", json={"template": "klasik"}, headers=auth_headers(stranger))

    assert resp.status_code == 403


# ── answering questions ───────────────────────────────────────────────────────

def test_answer_weaves_and_counts(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    monkeypatch.setattr(
        "app.routers.cv_fix.ai_cv_fix_answer",
        lambda bullet, question, answer, cv_text: "Kampanya bütçesini %20 verimle, ekipte tek başıma yönettim",
    )
    user, _, body = _bought(client, setup, auth_headers)

    resp = client.post(
        f"/cv-fix/{body['id']}/answer",
        json={"card_id": "card_2", "answer": "Ekipte tek başıma yaptım"},
        headers=auth_headers(user),
    )

    assert resp.status_code == 200
    card = resp.json()
    assert card["kind"] == "rewrite"
    assert card["after"] == "Kampanya bütçesini %20 verimle, ekipte tek başıma yönettim"
    assert card["answer"] == "Ekipte tek başıma yaptım"
    again = client.get(f"/cv-fix/{body['id']}", headers=auth_headers(user)).json()
    assert again["answer_calls"] == 1
    assert again["answers_left"] == 7


def test_ninth_answer_is_409(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    called = []
    monkeypatch.setattr("app.routers.cv_fix.ai_cv_fix_answer", lambda *a: called.append(1) or "x")
    user, _, body = _bought(client, setup, auth_headers)
    fix = db_session.query(CvFix).one()
    fix.answer_calls = 8
    db_session.commit()

    resp = client.post(
        f"/cv-fix/{body['id']}/answer", json={"card_id": "card_2", "answer": "Evet"}, headers=auth_headers(user)
    )

    assert resp.status_code == 409
    assert called == []


def test_unsafe_answer_result_is_422_card_unchanged(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    monkeypatch.setattr(
        "app.routers.cv_fix.ai_cv_fix_answer",
        lambda *a: "Kampanya bütçesini %20 verimle yönettim ve satışı %50 artırdım",
    )
    user, _, body = _bought(client, setup, auth_headers)

    resp = client.post(
        f"/cv-fix/{body['id']}/answer", json={"card_id": "card_2", "answer": "Ekiple yaptım"}, headers=auth_headers(user)
    )

    assert resp.status_code == 422
    again = client.get(f"/cv-fix/{body['id']}", headers=auth_headers(user)).json()
    card = next(c for c in again["cards"] if c["id"] == "card_2")
    assert card["kind"] == "fill_free"
    assert again["answer_calls"] == 1


# ── follow-ups from the final review ─────────────────────────────────────────

def test_an_existing_fix_opens_even_when_ai_is_off(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    user, cv, _ = setup(balance=3)
    first = post_fix(client, cv, auth_headers(user)).json()
    import app.services.ai_service as ai
    monkeypatch.setattr(ai, "is_ai_enabled", lambda: False)

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 200
    assert resp.json()["id"] == first["id"]


def test_a_save_made_while_an_answer_is_worked_in_is_kept(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    user, _, body = _bought(client, setup, auth_headers)
    headers = auth_headers(user)

    def answer_while_the_person_edits(bullet, question, answer, cv_text):
        # The editor autosaves while the model is working on the answer.
        client.patch(
            f"/cv-fix/{body['id']}",
            json={"cards": [{"id": "card_1", "status": "accepted", "answer": ""}]},
            headers=headers,
        )
        return "Kampanya bütçesini %20 verimle, ekipte tek başıma yönettim"

    monkeypatch.setattr("app.routers.cv_fix.ai_cv_fix_answer", answer_while_the_person_edits)

    resp = client.post(f"/cv-fix/{body['id']}/answer", json={"card_id": "card_2", "answer": "Tek başıma"}, headers=headers)

    assert resp.status_code == 200
    again = client.get(f"/cv-fix/{body['id']}", headers=headers).json()
    assert [c["status"] for c in again["cards"]] == ["accepted", "pending"]
    assert again["cards"][1]["kind"] == "rewrite"


def test_a_failed_answer_call_gives_the_turn_back(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    monkeypatch.setattr("app.routers.cv_fix.ai_cv_fix_answer", lambda *a: None)
    user, _, body = _bought(client, setup, auth_headers)

    resp = client.post(f"/cv-fix/{body['id']}/answer", json={"card_id": "card_2", "answer": "Evet"}, headers=auth_headers(user))

    assert resp.status_code == 502
    assert client.get(f"/cv-fix/{body['id']}", headers=auth_headers(user)).json()["answer_calls"] == 0


def test_an_oversized_document_is_refused(client, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)
    doc = body["document"]
    doc["summary"] = "a" * 210_000

    resp = client.patch(f"/cv-fix/{body['id']}", json={"document": doc}, headers=auth_headers(user))

    assert resp.status_code == 413


def test_an_admin_can_read_but_not_change_someone_elses_fix(client, db_session, setup, make_user, auth_headers, fix_ai, monkeypatch):
    called = []
    monkeypatch.setattr("app.routers.cv_fix.ai_cv_fix_answer", lambda *a: called.append(1) or "x")
    _, _, body = _bought(client, setup, auth_headers)
    admin = make_user(email="admin-fix@test.com", role="admin")

    assert client.get(f"/cv-fix/{body['id']}", headers=auth_headers(admin)).status_code == 200
    assert client.patch(f"/cv-fix/{body['id']}", json={"template": "klasik"}, headers=auth_headers(admin)).status_code == 403
    resp = client.post(f"/cv-fix/{body['id']}/answer", json={"card_id": "card_2", "answer": "x"}, headers=auth_headers(admin))
    assert resp.status_code == 403
    assert called == []
