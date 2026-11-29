"""
CV fix router - "fix my CV and download it" (paid, after a finished analysis).

Endpoints:
    POST  /cv-fix/{cv_id}            - buy the fix (or reopen the existing one, free)
    GET   /cv-fix/by-cv/{cv_id}      - the fix id for a CV, 404 if none
    GET   /cv-fix/{fix_id}           - the document, cards and template
    PATCH /cv-fix/{fix_id}           - autosave: document, card states, template
    POST  /cv-fix/{fix_id}/answer    - work a free-text answer into its line

Money rules, in the order POST applies them:
- Nothing is charged when the AI is off, the CV is not the caller's, the
  analysis is not finished, or the CV is too long to send whole.
- A "processing" row is inserted BEFORE charging. cv_id is unique, so a second
  request for the same CV (a double click) fails on the insert, not after paying.
- The charge is written to the session before the AI call but only committed
  with the finished fix (or with its refund). If the process dies mid-call the
  database rolls the charge back on its own. A processing row older than
  STALE_AFTER is such a dead request: it is cleared so the person can try again,
  and any charge for it that did get committed is refunded.
- An AI failure, or a document that does not match the CV twice in a row, is
  refunded. Buying the fix also opens the analysis report.
"""

import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.dependencies import charge, get_current_user, get_db
from app.models.credit_transaction import CreditTransaction
from app.models.cv_fix import CvFix
from app.models.user import User
from app.services import ai_service
from app.services.credit_service import CreditService
from app.services.cv_fix_ai import CV_FIX_MAX_CHARS, ai_cv_fix, ai_cv_fix_answer
from app.services.cv_fix_guards import card_is_safe, document_is_faithful, filter_cards, sanitize_document
from app.services.cv_fix_schema import FixCard, ResumeDocument
from app.services.cv_service import CVService
from app.utils.hashids import decode_id, encode_id

logger = logging.getLogger("cvision.routers.cv_fix")

router = APIRouter(prefix="/cv-fix", tags=["CV Fix"])

MAX_ANSWER_CALLS = 8
# A real CV document is a few KB; this only stops a client storing junk.
MAX_DOCUMENT_CHARS = 200_000
STALE_AFTER = timedelta(minutes=10)

TemplateId = Literal["klasik", "modern", "kompakt"]
CardStatus = Literal["pending", "accepted", "dismissed", "stale"]


# ── Schemas ──────────────────────────────────────────────────────────────────

class CardState(FixCard):
    status: CardStatus = "pending"
    answer: str = ""


class FixResponse(BaseModel):
    id: str
    cv_id: str
    status: str
    language: str | None
    document: ResumeDocument
    cards: list[CardState]
    template: TemplateId
    answer_calls: int
    answers_left: int


class CardPatch(BaseModel):
    id: str
    status: CardStatus
    answer: str = Field(default="", max_length=500)


class FixPatch(BaseModel):
    document: ResumeDocument | None = None
    cards: list[CardPatch] | None = None
    template: TemplateId | None = None


class AnswerRequest(BaseModel):
    card_id: str
    answer: str = Field(min_length=1, max_length=500)


# ── Helpers ──────────────────────────────────────────────────────────────────

def _response(fix: CvFix) -> FixResponse:
    return FixResponse(
        id=encode_id(fix.id),
        cv_id=encode_id(fix.cv_id),
        status=fix.status,
        language=fix.language,
        document=ResumeDocument.model_validate(fix.document),
        cards=[CardState.model_validate(c) for c in (fix.suggestions or [])],
        template=fix.template,
        answer_calls=fix.answer_calls,
        answers_left=max(0, MAX_ANSWER_CALLS - fix.answer_calls),
    )


def _aware(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.now(timezone.utc)
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _owned_fix(fix_id: str, user: User, db: Session, write: bool = False, lock: bool = False) -> CvFix:
    """The fix, if the caller may see it. Admins may read any fix (support),
    but only its owner may change it or spend its answer turns."""
    query = db.query(CvFix).filter(CvFix.id == decode_id(fix_id))
    if lock:
        query = query.with_for_update()
    fix = query.first()
    if fix is None or fix.status != "ready":
        raise HTTPException(status_code=404, detail="Fix not found.")
    if fix.user_id != user.id and (write or user.role != "admin"):
        raise HTTPException(status_code=403, detail="Forbidden.")
    return fix


def _unrefunded_charges(db: Session, user_id: int, cv_id: int) -> int:
    """Charges for this CV's fix that were never refunded (normally 0 or 1)."""
    rows = (
        db.query(CreditTransaction.reason)
        .filter(CreditTransaction.user_id == user_id, CreditTransaction.ref_id == str(cv_id))
        .all()
    )
    spent = sum(1 for (r,) in rows if r == "spend_cv_fix")
    refunded = sum(1 for (r,) in rows if r == "refund_failed_cv_fix")
    return spent - refunded


def _clear_stale(db: Session, fix: CvFix, user: User) -> None:
    owner = db.query(User).filter(User.id == fix.user_id).first() or user
    if _unrefunded_charges(db, owner.id, fix.cv_id) > 0:
        CreditService.refund(db, owner, settings.CREDIT_CV_FIX, "refund_failed_cv_fix", ref_id=str(fix.cv_id))
        logger.warning(f"CV fix for CV {fix.cv_id} was stuck in processing; refunded")
    db.delete(fix)
    db.commit()


def _fail(db: Session, fix: CvFix, user: User, why: str) -> HTTPException:
    CreditService.refund(db, user, settings.CREDIT_CV_FIX, "refund_failed_cv_fix", ref_id=str(fix.cv_id))
    db.delete(fix)
    db.commit()
    logger.error(f"CV fix for CV {fix.cv_id} failed ({why}); refunded")
    return HTTPException(status_code=502, detail="CV düzeltme şu an oluşturulamadı. Kredin iade edildi.")


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/{cv_id}", response_model=FixResponse, summary="Buy (or reopen) the CV fix")
def start_cv_fix(
    cv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from fastapi.responses import JSONResponse

    cv = CVService.get_cv(decode_id(cv_id), current_user, db)
    if cv is None or cv.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="CV not found.")
    analysis = cv.analysis_result
    text = cv.extracted_text or ""
    if cv.status != "completed" or analysis is None or not text.strip():
        raise HTTPException(status_code=409, detail="The analysis of this CV is not finished.")
    if len(text) > CV_FIX_MAX_CHARS:
        raise HTTPException(status_code=422, detail="This CV is too long for the fix.")

    existing = db.query(CvFix).filter(CvFix.cv_id == cv.id).first()
    if existing is not None and existing.status == "ready":
        # Reopening costs nothing and needs no AI, so it works even when the
        # AI is switched off.
        return JSONResponse(status_code=200, content=_response(existing).model_dump(mode="json"))

    if not ai_service.is_ai_enabled():
        raise HTTPException(status_code=503, detail="AI servisi şu an kullanılamıyor.")

    if existing is not None:
        if datetime.now(timezone.utc) - _aware(existing.created_at) < STALE_AFTER:
            raise HTTPException(status_code=409, detail="This fix is already being prepared.")
        _clear_stale(db, existing, current_user)

    fix = CvFix(cv_id=cv.id, user_id=current_user.id, status="processing")
    db.add(fix)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This fix is already being prepared.")

    try:
        charge(db, current_user, settings.CREDIT_CV_FIX, "spend_cv_fix", ref_id=str(cv.id))
    except HTTPException:
        db.delete(fix)
        db.commit()
        raise

    report = list(analysis.ai_suggestions or [])
    output = None
    for attempt in (1, 2):
        candidate = ai_cv_fix(text, report, analysis.detected_domain)
        if candidate is None:
            break
        if document_is_faithful(candidate.document, text):
            output = candidate
            break
        logger.warning(f"CV fix for CV {cv.id}: document did not match the CV (attempt {attempt})")
    if output is None:
        raise _fail(db, fix, current_user, "no faithful output")

    lang = ai_service.detect_language(text)
    clean = sanitize_document(output.document, text)
    cards = filter_cards(output.cards, clean, text, lang=lang)
    document = clean.model_dump()
    fix.language = lang
    fix.original = document
    fix.document = document
    fix.suggestions = [CardState(**c.model_dump()).model_dump() for c in cards]
    fix.status = "ready"
    analysis.is_unlocked = True
    db.commit()
    db.refresh(fix)
    logger.info(f"CV fix ready for CV {cv.id}: {len(cards)}/{len(output.cards)} cards kept")
    return JSONResponse(status_code=201, content=_response(fix).model_dump(mode="json"))


@router.get("/by-cv/{cv_id}", summary="Find the fix for a CV")
def find_cv_fix(
    cv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    fix = (
        db.query(CvFix)
        .filter(CvFix.cv_id == decode_id(cv_id), CvFix.user_id == current_user.id, CvFix.status == "ready")
        .first()
    )
    if fix is None:
        raise HTTPException(status_code=404, detail="No fix for this CV.")
    return {"id": encode_id(fix.id)}


@router.get("/{fix_id}", response_model=FixResponse, summary="Get a CV fix")
def get_cv_fix(
    fix_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _response(_owned_fix(fix_id, current_user, db))


@router.patch("/{fix_id}", response_model=FixResponse, summary="Save edits to a CV fix")
def save_cv_fix(
    fix_id: str,
    body: FixPatch,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    fix = _owned_fix(fix_id, current_user, db, write=True)
    if body.document is not None:
        document = body.document.model_dump()
        if len(json.dumps(document, ensure_ascii=False)) > MAX_DOCUMENT_CHARS:
            raise HTTPException(status_code=413, detail="This CV is too large to save.")
        fix.document = document
    if body.template is not None:
        fix.template = body.template
    if body.cards is not None:
        by_id = {c.id: c for c in body.cards}
        updated = []
        for card in fix.suggestions or []:
            patch = by_id.get(card["id"])
            if patch is not None:
                card = {**card, "status": patch.status, "answer": patch.answer}
            updated.append(card)
        fix.suggestions = updated
    db.commit()
    db.refresh(fix)
    return _response(fix)


@router.post("/{fix_id}/answer", response_model=CardState, summary="Work an answer into a line")
def answer_card(
    fix_id: str,
    body: AnswerRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Reserve one answer turn under a row lock, so two answers sent together
    # cannot both pass the limit. The model is called without holding it.
    fix = _owned_fix(fix_id, current_user, db, write=True, lock=True)
    card = next((c for c in fix.suggestions or [] if c["id"] == body.card_id), None)
    if card is None or card["kind"] != "fill_free":
        raise HTTPException(status_code=404, detail="Question not found.")
    if fix.answer_calls >= MAX_ANSWER_CALLS:
        raise HTTPException(status_code=409, detail="No answers left for this fix.")
    fix.answer_calls += 1
    language = fix.language or ""
    cv_text = fix.cv.extracted_text or ""
    db.commit()

    rewritten = ai_cv_fix_answer(card["before"], card["question"], body.answer, cv_text)

    # Re-read: the editor may have autosaved while the model was working, and
    # its changes to other cards must survive this write.
    db.expire(fix)
    fix = _owned_fix(fix_id, current_user, db, write=True, lock=True)
    if not rewritten:
        fix.answer_calls = max(0, fix.answer_calls - 1)  # our failure, not their turn
        db.commit()
        raise HTTPException(status_code=502, detail="Could not use the answer right now.")

    candidate = FixCard(**{**{k: card[k] for k in FixCard.model_fields}, "kind": "rewrite", "after": rewritten})
    if not card_is_safe(candidate, cv_text, answer=body.answer, lang=language):
        db.commit()
        raise HTTPException(status_code=422, detail="The rewrite added something that is not in your CV.")

    new_card = CardState(**candidate.model_dump(), status="pending", answer=body.answer)
    fix.suggestions = [new_card.model_dump() if c["id"] == body.card_id else c for c in fix.suggestions or []]
    db.commit()
    return new_card
