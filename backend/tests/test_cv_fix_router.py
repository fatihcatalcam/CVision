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
    def _make(balance=5, text=CV_TEXT, status="completed", email="fix@test.com", preview_used=True):
        user = make_user(email=email)
        # Most tests here are about the pay-first flow, which is what an
        # account that has had its free preview gets.
        if preview_used:
            user.free_fix_used_at = datetime.now(timezone.utc)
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
    # The rewrite arrives written in; the question waits for an answer.
    assert {c["kind"]: c["status"] for c in body["cards"]} == {"rewrite": "accepted", "fill_free": "pending"}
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


# ── free preview ──────────────────────────────────────────────────────────────

def two_rewrites_and_a_question() -> CvFixOutput:
    second = make_card(
        id="c2", target_path="experience[exp_1].bullets[1]",
        before="Kampanya bütçesini %20 verimle yönettim",
        after="Kampanya bütçesini %20 verimle yönettim ve ekibe aktardım",
    )
    # The question asks about a line no rewrite touches: a rewrite wins its line.
    question = make_card(id="q1", kind="fill_structured", target_path="contact.headline", before="", after="",
                         question="Hangi pozisyona başvuruyorsun?")
    return CvFixOutput(document=make_doc(), cards=[question, make_card(), second])


def test_free_cards_are_the_first_rewrites_topped_up_in_order():
    from app.routers.cv_fix import _free_ids
    cards = [
        {"id": "q1", "kind": "fill_free"}, {"id": "c1", "kind": "rewrite"},
        {"id": "s1", "kind": "fill_structured"}, {"id": "c2", "kind": "rewrite"},
        {"id": "c3", "kind": "rewrite"},
    ]
    assert _free_ids(cards) == {"c1", "c2"}
    assert _free_ids(cards[:3]) == {"c1", "q1"}
    assert _free_ids([]) == set()


def test_first_fix_of_an_account_is_a_free_preview(client, db_session, setup, auth_headers, fix_ai):
    user, cv, analysis = setup(balance=0, preview_used=False)

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 201
    body = resp.json()
    assert body["paid"] is False
    assert balance(db_session, user) == 0
    assert reasons(db_session, user) == []
    db_session.refresh(user)
    db_session.refresh(analysis)
    assert user.free_fix_used_at is not None
    assert analysis.is_unlocked is False


def test_preview_opens_two_cards_and_sends_nothing_of_the_rest(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    monkeypatch.setattr("app.routers.cv_fix.FREE_CARDS", 1)
    user, cv, _ = setup(balance=0, preview_used=False)

    body = post_fix(client, cv, auth_headers(user)).json()

    by_kind = {c["kind"]: c for c in body["cards"]}
    assert by_kind["rewrite"]["locked"] is False
    assert by_kind["rewrite"]["after"] == "Stok takibini düzenli olarak yürüttüm"
    locked = by_kind["fill_free"]
    assert locked["locked"] is True
    assert locked["question"] == "" and locked["after"] == "" and locked["fields"] == []
    assert locked["title"] and locked["before"]
    # A reload serves the same locked view.
    again = client.get(f"/cv-fix/{body['id']}", headers=auth_headers(user)).json()
    assert [c["locked"] for c in again["cards"]] == [c["locked"] for c in body["cards"]]


def test_two_free_cards_by_default(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=0, preview_used=False)
    fix_ai.outputs["value"] = [two_rewrites_and_a_question()]

    body = post_fix(client, cv, auth_headers(user)).json()

    open_ = [c for c in body["cards"] if not c["locked"]]
    assert sorted(c["kind"] for c in open_) == ["rewrite", "rewrite"]
    assert [c["kind"] for c in body["cards"] if c["locked"]] == ["fill_structured"]


def test_the_preview_is_one_per_account(client, db_session, setup, make_cv, auth_headers, fix_ai):
    user, cv, _ = setup(balance=0, preview_used=False)
    post_fix(client, cv, auth_headers(user))
    other = make_cv(user, extracted_text=CV_TEXT, status="completed")
    db_session.add(AnalysisResult(cv_id=other.id, is_unlocked=False, ai_suggestions=[]))
    db_session.commit()

    resp = post_fix(client, other, auth_headers(user))

    assert resp.status_code == 402
    assert len(fix_ai.calls) == 1


def test_deleting_the_cv_does_not_give_the_preview_back(client, db_session, setup, make_cv, auth_headers, fix_ai):
    user, cv, _ = setup(balance=0, preview_used=False)
    post_fix(client, cv, auth_headers(user))
    db_session.delete(cv)
    db_session.commit()
    db_session.refresh(user)

    assert user.free_fix_used_at is not None


def test_a_failed_preview_gives_the_preview_back(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=0, preview_used=False)
    fix_ai.outputs["value"] = [None]

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 502
    assert "iade" not in resp.json()["message"]
    assert reasons(db_session, user) == []
    assert db_session.query(CvFix).count() == 0
    db_session.refresh(user)
    assert user.free_fix_used_at is None


def test_a_stale_preview_row_gives_the_preview_back(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=0, preview_used=False)
    user.free_fix_used_at = datetime.now(timezone.utc)
    stale = CvFix(cv_id=cv.id, user_id=user.id, status="processing", paid=False)
    stale.created_at = datetime.now(timezone.utc) - timedelta(minutes=11)
    db_session.add(stale)
    db_session.commit()

    resp = post_fix(client, cv, auth_headers(user))

    assert resp.status_code == 201
    assert resp.json()["paid"] is False
    assert reasons(db_session, user) == []


def _previewed(client, setup, auth_headers, balance=3):
    user, cv, analysis = setup(balance=balance, preview_used=False)
    body = post_fix(client, cv, auth_headers(user)).json()
    return user, cv, analysis, body


def test_unlock_charges_three_opens_every_card_and_the_report(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    monkeypatch.setattr("app.routers.cv_fix.FREE_CARDS", 1)
    user, _, analysis, body = _previewed(client, setup, auth_headers, balance=3)

    resp = client.post(f"/cv-fix/{body['id']}/unlock", headers=auth_headers(user))

    assert resp.status_code == 200
    out = resp.json()
    assert out["paid"] is True
    assert all(c["locked"] is False for c in out["cards"])
    question = next(c for c in out["cards"] if c["kind"] == "fill_free")
    assert question["question"].startswith("Bu işi")
    assert balance(db_session, user) == 0
    assert reasons(db_session, user)[-1] == "spend_cv_fix"
    db_session.refresh(analysis)
    assert analysis.is_unlocked is True


def test_unlock_without_credits_is_402_and_stays_locked(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    monkeypatch.setattr("app.routers.cv_fix.FREE_CARDS", 1)
    user, _, _, body = _previewed(client, setup, auth_headers, balance=2)

    resp = client.post(f"/cv-fix/{body['id']}/unlock", headers=auth_headers(user))

    assert resp.status_code == 402
    again = client.get(f"/cv-fix/{body['id']}", headers=auth_headers(user)).json()
    assert again["paid"] is False
    assert any(c["locked"] for c in again["cards"])
    assert balance(db_session, user) == 2


def test_unlocking_twice_charges_once(client, db_session, setup, auth_headers, fix_ai):
    user, _, _, body = _previewed(client, setup, auth_headers, balance=6)

    first = client.post(f"/cv-fix/{body['id']}/unlock", headers=auth_headers(user))
    second = client.post(f"/cv-fix/{body['id']}/unlock", headers=auth_headers(user))

    assert first.status_code == second.status_code == 200
    assert balance(db_session, user) == 6 - settings.CREDIT_CV_FIX


def test_only_the_owner_can_unlock(client, db_session, setup, make_user, auth_headers, fix_ai):
    _, _, _, body = _previewed(client, setup, auth_headers)
    stranger = make_user(email="stranger@test.com")
    CreditService.grant(db_session, stranger, 3, "grant_signup")

    resp = client.post(f"/cv-fix/{body['id']}/unlock", headers=auth_headers(stranger))

    assert resp.status_code == 403
    assert balance(db_session, stranger) == 3


def test_questions_wait_for_the_unlock(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    user, _, _, body = _previewed(client, setup, auth_headers)
    monkeypatch.setattr("app.routers.cv_fix.ai_cv_fix_answer", lambda *a: "should not be called")
    question = next(c for c in body["cards"] if c["kind"] == "fill_free")

    resp = client.post(f"/cv-fix/{body['id']}/answer", json={"card_id": question["id"], "answer": "Tek başıma"},
                       headers=auth_headers(user))

    assert resp.status_code == 403


def test_saving_a_preview_keeps_locked_cards_as_they_are(client, db_session, setup, auth_headers, fix_ai, monkeypatch):
    monkeypatch.setattr("app.routers.cv_fix.FREE_CARDS", 1)
    user, _, _, body = _previewed(client, setup, auth_headers)
    locked = next(c for c in body["cards"] if c["locked"])
    open_ = next(c for c in body["cards"] if not c["locked"])

    resp = client.patch(f"/cv-fix/{body['id']}", headers=auth_headers(user), json={
        "template": "klasik",
        "cards": [{"id": locked["id"], "status": "dismissed"}, {"id": open_["id"], "status": "accepted"}],
    })

    assert resp.status_code == 200
    states = {c["id"]: c["status"] for c in resp.json()["cards"]}
    assert states[locked["id"]] == "pending"
    assert states[open_["id"]] == "accepted"
    assert resp.json()["template"] == "klasik"


def test_me_says_whether_the_free_preview_is_still_there(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=0, preview_used=False)
    assert client.get("/auth/me", headers=auth_headers(user)).json()["free_fix_available"] is True

    post_fix(client, cv, auth_headers(user))

    assert client.get("/auth/me", headers=auth_headers(user)).json()["free_fix_available"] is False


def test_a_paid_first_fix_reports_paid(client, db_session, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=3)

    body = post_fix(client, cv, auth_headers(user)).json()

    assert body["paid"] is True
    assert all(c["locked"] is False for c in body["cards"])


# ── photo and templates ──────────────────────────────────────────────────────

import base64  # noqa: E402

JPEG = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff\xe0" + b"\x00" * 64).decode()
PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64).decode()


def put_photo(client, fix_id, photo, headers):
    return client.put(f"/cv-fix/{fix_id}/photo", json={"photo": photo}, headers=headers)


def test_photo_set_and_returned(client, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)
    assert body["photo"] is None

    resp = put_photo(client, body["id"], JPEG, auth_headers(user))

    assert resp.status_code == 200
    assert resp.json()["photo"] == JPEG
    again = client.get(f"/cv-fix/{body['id']}", headers=auth_headers(user)).json()
    assert again["photo"] == JPEG
    assert put_photo(client, body["id"], PNG, auth_headers(user)).json()["photo"] == PNG


def test_photo_cleared(client, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)
    put_photo(client, body["id"], JPEG, auth_headers(user))

    resp = client.delete(f"/cv-fix/{body['id']}/photo", headers=auth_headers(user))

    assert resp.status_code == 200
    assert resp.json()["photo"] is None


def test_photo_allowed_in_preview(client, setup, auth_headers, fix_ai):
    user, cv, _ = setup(balance=0, preview_used=False)
    body = post_fix(client, cv, auth_headers(user)).json()
    assert body["paid"] is False

    resp = put_photo(client, body["id"], JPEG, auth_headers(user))

    assert resp.status_code == 200
    assert resp.json()["photo"] == JPEG


def test_photo_owner_only(client, setup, make_user, auth_headers, fix_ai):
    _, _, body = _bought(client, setup, auth_headers)
    stranger = make_user(email="other@test.com")

    assert put_photo(client, body["id"], JPEG, auth_headers(stranger)).status_code == 403
    assert client.delete(f"/cv-fix/{body['id']}/photo", headers=auth_headers(stranger)).status_code == 403


def test_photo_rejects_other_types(client, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)
    gif = "data:image/gif;base64," + base64.b64encode(b"GIF89a" + b"\x00" * 16).decode()

    assert put_photo(client, body["id"], gif, auth_headers(user)).status_code == 422
    assert put_photo(client, body["id"], "https://example.com/me.jpg", auth_headers(user)).status_code == 422


def test_photo_rejects_non_image_bytes(client, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)
    fake = "data:image/jpeg;base64," + base64.b64encode(b"hello, not a picture").decode()

    assert put_photo(client, body["id"], fake, auth_headers(user)).status_code == 422
    assert put_photo(client, body["id"], "data:image/jpeg;base64,@@@", auth_headers(user)).status_code == 422


def test_photo_too_large(client, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)
    big = JPEG + "A" * (300_001 - len(JPEG))

    assert put_photo(client, body["id"], big, auth_headers(user)).status_code == 422


def test_new_template_ids_saved(client, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)

    for template in ["serit", "zarif", "kart", "merkez", "sicak", "cizgi"]:
        resp = client.patch(f"/cv-fix/{body['id']}", json={"template": template}, headers=auth_headers(user))
        assert resp.status_code == 200
        assert client.get(f"/cv-fix/{body['id']}", headers=auth_headers(user)).json()["template"] == template


# ── Start over and section order ─────────────────────────────────────────────

def test_the_fix_carries_the_original_document_for_a_fresh_start(client, setup, auth_headers, fix_ai):
    # "Start over" puts the AI's first copy back, so the editor needs it even
    # after the person has changed the document.
    user, _, body = _bought(client, setup, auth_headers)
    first = body["document"]
    changed = {**first, "summary": "Elle yazdım."}
    client.patch(f"/cv-fix/{body['id']}", json={"document": changed}, headers=auth_headers(user))

    again = client.get(f"/cv-fix/{body['id']}", headers=auth_headers(user)).json()
    assert again["document"]["summary"] == "Elle yazdım."
    assert again["original"] == first


def test_the_section_order_is_saved_with_the_document(client, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)
    order = ["education", "summary", "experience", "skills", "projects", "languages", "certificates", "other"]
    doc = {**body["document"], "section_order": order}

    resp = client.patch(f"/cv-fix/{body['id']}", json={"document": doc}, headers=auth_headers(user))

    assert resp.status_code == 200
    again = client.get(f"/cv-fix/{body['id']}", headers=auth_headers(user)).json()
    assert again["document"]["section_order"] == order


def test_an_unknown_section_in_the_order_is_refused(client, setup, auth_headers, fix_ai):
    user, _, body = _bought(client, setup, auth_headers)
    doc = {**body["document"], "section_order": ["hobbies", "summary"]}

    resp = client.patch(f"/cv-fix/{body['id']}", json={"document": doc}, headers=auth_headers(user))

    assert resp.status_code == 422


# ── The fix writes the CV itself ─────────────────────────────────────────────
# The founder: the point is that the AI writes a better CV, not that the person
# accepts cards one by one. Rewrites arrive already written into the CV; the
# person can put any line back. Questions are few and optional.

B0 = "experience[exp_1].bullets[0]"
B1 = "experience[exp_1].bullets[1]"


def _bullets(doc):
    return doc["experience"][0]["bullets"]


def test_a_paid_fix_arrives_with_its_rewrites_written_in(client, setup, auth_headers, fix_ai):
    _, _, body = _bought(client, setup, auth_headers)

    assert _bullets(body["document"])[0] == "Stok takibini düzenli olarak yürüttüm"
    status = {c["kind"]: c["status"] for c in body["cards"]}
    assert status == {"rewrite": "accepted", "fill_free": "pending"}
    # "Start over" returns to this, not to the unimproved copy.
    assert body["original"] == body["document"]


def test_a_preview_writes_in_only_its_open_rewrites(client, setup, auth_headers, fix_ai, monkeypatch):
    monkeypatch.setattr("app.routers.cv_fix.FREE_CARDS", 1)
    fix_ai.outputs["value"] = [two_rewrites_and_a_question()]
    user, _, _, body = _previewed(client, setup, auth_headers)

    bullets = _bullets(body["document"])
    assert bullets[0] == "Stok takibini düzenli olarak yürüttüm"
    # The locked rewrite's text must not reach the browser through the document.
    assert bullets[1] == "Kampanya bütçesini %20 verimle yönettim"
    locked = next(c for c in body["cards"] if c["target_path"] == B1)
    assert locked["locked"] is True and locked["status"] == "pending"


def test_unlocking_writes_in_the_rest(client, setup, auth_headers, fix_ai, monkeypatch):
    monkeypatch.setattr("app.routers.cv_fix.FREE_CARDS", 1)
    fix_ai.outputs["value"] = [two_rewrites_and_a_question()]
    user, _, _, body = _previewed(client, setup, auth_headers)

    out = client.post(f"/cv-fix/{body['id']}/unlock", headers=auth_headers(user)).json()

    assert _bullets(out["document"])[1] == "Kampanya bütçesini %20 verimle yönettim ve ekibe aktardım"
    assert next(c for c in out["cards"] if c["target_path"] == B1)["status"] == "accepted"
    assert _bullets(out["original"])[1] == "Kampanya bütçesini %20 verimle yönettim ve ekibe aktardım"


def test_unlocking_leaves_a_line_alone_that_changed_meanwhile(client, setup, auth_headers, fix_ai, monkeypatch):
    monkeypatch.setattr("app.routers.cv_fix.FREE_CARDS", 1)
    fix_ai.outputs["value"] = [two_rewrites_and_a_question()]
    user, _, _, body = _previewed(client, setup, auth_headers)
    doc = body["document"]
    doc["experience"][0]["bullets"][1] = "Elle değiştirdim"
    client.patch(f"/cv-fix/{body['id']}", json={"document": doc}, headers=auth_headers(user))

    out = client.post(f"/cv-fix/{body['id']}/unlock", headers=auth_headers(user)).json()

    assert _bullets(out["document"])[1] == "Elle değiştirdim"
    assert next(c for c in out["cards"] if c["target_path"] == B1)["status"] == "pending"


def test_at_most_two_questions_are_kept(client, setup, auth_headers, fix_ai):
    # Four questions on four different places, so only the cap can drop them.
    questions = [
        make_card(id=f"q{n}", kind="fill_structured", target_path=path, before="", after="",
                  question="Bunu ekler misin?")
        for n, path in enumerate(["contact.headline", "contact.email", "contact.phone", "summary"], start=1)
    ]
    fix_ai.outputs["value"] = [CvFixOutput(document=make_doc(), cards=[make_card(), *questions])]

    _, _, body = _bought(client, setup, auth_headers)

    assert [c["kind"] for c in body["cards"]].count("rewrite") == 1
    assert len([c for c in body["cards"] if c["kind"] != "rewrite"]) == 2


def test_one_change_per_line(client, setup, auth_headers, fix_ai):
    twin = make_card(id="c9", after="Stok takibini her gün yürüttüm")
    fix_ai.outputs["value"] = [CvFixOutput(document=make_doc(), cards=[make_card(), twin])]

    _, _, body = _bought(client, setup, auth_headers)

    assert [c["target_path"] for c in body["cards"]] == [B0]
    assert _bullets(body["document"])[0] == "Stok takibini düzenli olarak yürüttüm"


def test_a_missing_summary_is_written_in(client, setup, auth_headers, fix_ai):
    summary = make_card(
        id="s1", section="summary", target_path="summary", before="",
        after="Pazarlama uzmanı; kampanya bütçesi ve stok takibi yönettim.",
    )
    fix_ai.outputs["value"] = [CvFixOutput(document=make_doc(), cards=[summary])]

    _, _, body = _bought(client, setup, auth_headers)

    assert body["document"]["summary"] == "Pazarlama uzmanı; kampanya bütçesi ve stok takibi yönettim."
