"""
CV fix router - "fix my CV and download it" (after a finished analysis).

Endpoints:
    POST  /cv-fix/{cv_id}            - start the fix (or reopen the existing one, free)
    POST  /cv-fix/{fix_id}/unlock    - pay for a free preview: every card, editing, download
    GET   /cv-fix/by-cv/{cv_id}      - the fix id for a CV, 404 if none
    GET   /cv-fix/{fix_id}           - the document, cards and template
    PATCH /cv-fix/{fix_id}           - autosave: document, card states, template
    POST  /cv-fix/{fix_id}/answer    - work a free-text answer into its line
    PUT   /cv-fix/{fix_id}/photo     - set the optional photo (also in a preview)
    DELETE /cv-fix/{fix_id}/photo    - remove it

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

Free preview: an account's first fix is made without charging (the claim on
users.free_fix_used_at is written with the "processing" row and given back if
the AI fails or the row goes stale). Until it is unlocked (paid = False) only
FREE_CARDS cards are served whole; the others keep their title, reason and the
person's own line, and their new text never leaves the server. Saving cannot
change a locked card, and the free-text questions wait for the unlock.
"""

import base64
import binascii
import copy
import json
import logging
import re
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
from app.services.cv_fix_guards import (
    card_is_safe, document_is_faithful, filter_cards, get_at, sanitize_document, set_at,
)
from app.services.cv_fix_schema import EditableResumeDocument, FixCard
from app.services.cv_service import CVService
from app.utils.hashids import decode_id, encode_id

logger = logging.getLogger("cvision.routers.cv_fix")

router = APIRouter(prefix="/cv-fix", tags=["CV Fix"])

MAX_ANSWER_CALLS = 8
# A real CV document is a few KB; this only stops a client storing junk.
MAX_DOCUMENT_CHARS = 200_000
STALE_AFTER = timedelta(minutes=10)
# Cards a preview serves whole.
FREE_CARDS = 2

TemplateId = Literal["klasik", "modern", "kompakt", "serit", "zarif", "kart", "merkez", "sicak", "cizgi"]
# The browser sends a 480 px JPEG (~40 KB); this leaves room and stops junk.
MAX_PHOTO_CHARS = 300_000
_PHOTO_MAGIC = {"jpeg": b"\xff\xd8\xff", "png": b"\x89PNG\r\n\x1a\n"}
CardStatus = Literal["pending", "accepted", "dismissed", "stale"]


# ── Schemas ──────────────────────────────────────────────────────────────────

class CardState(FixCard):
    status: CardStatus = "pending"
    answer: str = ""


class CardView(CardState):
    # A preview card whose new text is held back until the fix is unlocked.
    locked: bool = False


class FixResponse(BaseModel):
    id: str
    cv_id: str
    status: str
    paid: bool
    language: str | None
    document: EditableResumeDocument
    # The AI's first copy, for "start over".
    original: EditableResumeDocument | None = None
    cards: list[CardView]
    template: TemplateId
    answer_calls: int
    answers_left: int
    photo: str | None = None


class CardPatch(BaseModel):
    id: str
    status: CardStatus
    answer: str = Field(default="", max_length=500)


class FixPatch(BaseModel):
    document: EditableResumeDocument | None = None
    cards: list[CardPatch] | None = None
    template: TemplateId | None = None


class PhotoBody(BaseModel):
    photo: str = Field(min_length=1, max_length=MAX_PHOTO_CHARS)


class AnswerRequest(BaseModel):
    card_id: str
    answer: str = Field(min_length=1, max_length=500)


# ── Helpers ──────────────────────────────────────────────────────────────────

def _free_ids(cards: list[dict]) -> set[str]:
    """The cards a preview serves whole: the first rewrites in the AI's order
    (most useful first) - a rewrite is the one kind that shows the change -
    topped up from the other cards in order when there are too few."""
    rewrites = [c["id"] for c in cards if c.get("kind") == "rewrite"]
    others = [c["id"] for c in cards if c.get("kind") != "rewrite"]
    return set((rewrites + others)[:FREE_CARDS])


def _write_in(document: dict, cards: list[dict], ids: set[str]) -> None:
    """Write the given rewrite cards into the document and mark them accepted,
    in place. A card whose line no longer reads its `before` is left pending:
    the editor shows it as stale rather than overwrite what changed."""
    for card in cards:
        if card["id"] not in ids or card.get("kind") != "rewrite" or card.get("status") != "pending":
            continue
        if get_at(document, card["target_path"]) != card["before"]:
            continue
        if set_at(document, card["target_path"], card["after"]):
            card["status"] = "accepted"


def _card_view(card: dict, locked: bool) -> CardView:
    view = CardView.model_validate({**card, "locked": locked})
    if locked:
        view = view.model_copy(update={"after": "", "question": "", "fields": []})
    return view


def _response(fix: CvFix) -> FixResponse:
    cards = fix.suggestions or []
    free = None if fix.paid else _free_ids(cards)
    return FixResponse(
        id=encode_id(fix.id),
        cv_id=encode_id(fix.cv_id),
        status=fix.status,
        paid=fix.paid,
        language=fix.language,
        document=EditableResumeDocument.model_validate(fix.document),
        original=EditableResumeDocument.model_validate(fix.original) if fix.original else None,
        cards=[_card_view(c, locked=free is not None and c["id"] not in free) for c in cards],
        template=fix.template,
        answer_calls=fix.answer_calls,
        answers_left=max(0, MAX_ANSWER_CALLS - fix.answer_calls),
        photo=fix.photo,
    )


def _check_photo(data: str) -> str:
    """A JPEG or PNG data URL whose bytes really start like one; 422 otherwise."""
    match = re.fullmatch(r"data:image/(jpeg|png);base64,([A-Za-z0-9+/=]+)", data)
    if not match:
        raise HTTPException(status_code=422, detail="The photo must be a JPEG or PNG image.")
    try:
        head = base64.b64decode(match.group(2), validate=True)[:8]
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=422, detail="The photo could not be read.")
    if not head.startswith(_PHOTO_MAGIC[match.group(1)]):
        raise HTTPException(status_code=422, detail="The photo could not be read.")
    return data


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
    if not fix.paid:
        owner.free_fix_used_at = None  # the preview never arrived
    elif _unrefunded_charges(db, owner.id, fix.cv_id) > 0:
        CreditService.refund(db, owner, settings.CREDIT_CV_FIX, "refund_failed_cv_fix", ref_id=str(fix.cv_id))
        logger.warning(f"CV fix for CV {fix.cv_id} was stuck in processing; refunded")
    db.delete(fix)
    db.commit()


def _fail(db: Session, fix: CvFix, user: User, why: str) -> HTTPException:
    paid = fix.paid
    if paid:
        CreditService.refund(db, user, settings.CREDIT_CV_FIX, "refund_failed_cv_fix", ref_id=str(fix.cv_id))
    else:
        user.free_fix_used_at = None  # a failed preview does not use it up
    db.delete(fix)
    db.commit()
    logger.error(f"CV fix for CV {fix.cv_id} failed ({why}); {'refunded' if paid else 'preview given back'}")
    detail = "CV düzeltme şu an oluşturulamadı."
    return HTTPException(status_code=502, detail=f"{detail} Kredin iade edildi." if paid else detail)


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/{cv_id}", response_model=FixResponse, summary="Start (or reopen) the CV fix")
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

    # The account's first fix is a free preview. The claim is taken under a row
    # lock and committed with the processing row, so two CVs started together
    # cannot both be free.
    owner = db.query(User).filter(User.id == current_user.id).with_for_update().first() or current_user
    preview = owner.free_fix_used_at is None
    fix = CvFix(cv_id=cv.id, user_id=current_user.id, status="processing", paid=not preview)
    db.add(fix)
    if preview:
        owner.free_fix_used_at = datetime.now(timezone.utc)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This fix is already being prepared.")

    if not preview:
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
    clean = sanitize_document(output.document, text, lang=lang)
    cards = filter_cards(output.cards, clean, text, lang=lang)
    document = clean.model_dump()
    states = [CardState(**c.model_dump()).model_dump() for c in cards]
    # The fix writes the CV itself: rewrites arrive written in. A preview
    # writes in only its open cards, so no locked text reaches the browser.
    all_ids = {c["id"] for c in states}
    _write_in(document, states, all_ids if fix.paid else _free_ids(states))
    fix.language = lang
    # "Start over" returns to the CV as it was handed over, improvements in.
    fix.original = copy.deepcopy(document)
    fix.document = document
    fix.suggestions = states
    fix.status = "ready"
    if fix.paid:
        analysis.is_unlocked = True
    db.commit()
    db.refresh(fix)
    logger.info(
        f"CV fix ready for CV {cv.id}: {len(cards)}/{len(output.cards)} cards kept"
        f"{'' if fix.paid else ' (free preview)'}"
    )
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
        # A locked card cannot be accepted - its text was never sent - so a
        # preview's save leaves locked cards as they are.
        editable = None if fix.paid else _free_ids(fix.suggestions or [])
        updated = []
        for card in fix.suggestions or []:
            patch = by_id.get(card["id"])
            if patch is not None and (editable is None or card["id"] in editable):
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
    if not fix.paid:
        raise HTTPException(status_code=403, detail="Unlock the fix to answer its questions.")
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


@router.post("/{fix_id}/unlock", response_model=FixResponse, summary="Pay for a free preview")
def unlock_cv_fix(
    fix_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Row-locked, and a fix that is already paid comes back without a charge,
    # so a double click pays once.
    fix = _owned_fix(fix_id, current_user, db, write=True, lock=True)
    if not fix.paid:
        charge(db, current_user, settings.CREDIT_CV_FIX, "spend_cv_fix", ref_id=str(fix.cv_id))
        # Write in what the preview held back, in the CV and in the copy
        # "start over" returns to. JSON columns: assign new objects.
        cards = copy.deepcopy(fix.suggestions or [])
        locked = {c["id"] for c in cards} - _free_ids(cards)
        document = copy.deepcopy(fix.document)
        _write_in(document, cards, locked)
        if fix.original:
            original = copy.deepcopy(fix.original)
            _write_in(original, copy.deepcopy(fix.suggestions or []), locked)
            fix.original = original
        fix.document = document
        fix.suggestions = cards
        fix.paid = True
        if fix.cv.analysis_result is not None:
            fix.cv.analysis_result.is_unlocked = True
        db.commit()
        db.refresh(fix)
        logger.info(f"CV fix preview for CV {fix.cv_id} unlocked")
    return _response(fix)


@router.put("/{fix_id}/photo", response_model=FixResponse, summary="Set the photo")
def set_cv_fix_photo(
    fix_id: str,
    body: PhotoBody,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Allowed in a preview: like the template, the photo is how the CV looks,
    # not what the person pays for.
    fix = _owned_fix(fix_id, current_user, db, write=True)
    fix.photo = _check_photo(body.photo)
    db.commit()
    db.refresh(fix)
    return _response(fix)


@router.delete("/{fix_id}/photo", response_model=FixResponse, summary="Remove the photo")
def delete_cv_fix_photo(
    fix_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    fix = _owned_fix(fix_id, current_user, db, write=True)
    fix.photo = None
    db.commit()
    db.refresh(fix)
    return _response(fix)
