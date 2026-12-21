"""
Authentication router - handles user registration, login, and profile management.
Endpoints:
    POST  /auth/register          - Create a new user (unverified; mails a code)
    POST  /auth/verify-email      - Confirm the address with the code, sign in
    POST  /auth/resend-verification - Mail a new verification code
    POST  /auth/login             - Authenticate and receive JWT
    GET   /auth/me                - Get current user profile
    PATCH /auth/me                - Update display name
    POST  /auth/me/password       - Change password
    POST  /auth/forgot-password   - Request password reset code
    POST  /auth/verify-reset-code - Verify reset code
    POST  /auth/reset-password    - Set new password
"""

import re
import logging
import secrets
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.dependencies import get_db, get_current_user
from app.schemas.user import UserRegister, UserLogin, UserResponse, TokenResponse
from app.models.user import User
from app.auth.hashing import hash_password, verify_password
from app.auth.jwt_handler import create_access_token
from app.limiter import limiter
from app.config import settings
from app.auth.email_checks import is_disposable
from app.services.email_service import send_verification_email, send_welcome_email

logger = logging.getLogger("cvision.routers.auth")

router = APIRouter(prefix="/auth", tags=["Authentication"])

MAX_RESET_ATTEMPTS = 5
MAX_VERIFY_ATTEMPTS = 5
VERIFY_CODE_TTL = timedelta(minutes=30)
# A new code at most once a minute, so the resend button cannot be used to
# fire mail at somebody else's inbox.
VERIFY_RESEND_COOLDOWN = timedelta(seconds=60)


class ForgotPasswordRequest(BaseModel):
    email: str


class VerifyResetCodeRequest(BaseModel):
    email: str
    code: str


class ResetPasswordRequest(BaseModel):
    email: str
    code: str
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator('new_password')
    @classmethod
    def validate_new_password(cls, v: str) -> str:
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must contain at least one lowercase letter")
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least one number")
        return v


class UserUpdateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator('new_password')
    @classmethod
    def validate_password_complexity(cls, v: str) -> str:
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must contain at least one lowercase letter")
        if not re.search(r"\d", v):
            raise ValueError("Password must contain at least one number")
        return v


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user",
)
@limiter.limit("5/minute")
def register(request: Request, user_data: UserRegister, db: Session = Depends(get_db)):
    """Create the account unverified and mail it a code.

    Nothing is granted here - no credits, no welcome mail. Those wait for the
    code (see _open_verified_account), so an address nobody can read never gets
    anything.
    """
    if is_disposable(user_data.email):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="disposable_email")

    user = db.query(User).filter(User.email == user_data.email).first()
    if user and (user.email_verified_at is not None or user.google_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists",
        )

    if user:
        # Signed up before but never confirmed. Whoever does it now takes the
        # address over, password included: otherwise anyone could squat an
        # address by signing up with it and leave its owner locked out, and the
        # squatter's password would survive the owner's verification.
        user.full_name = user_data.full_name
        user.password_hash = hash_password(user_data.password)
        user.language = user_data.language
        user.referred_by_id = None
    else:
        user = User(
            full_name=user_data.full_name,
            email=user_data.email,
            password_hash=hash_password(user_data.password),
            role="user",
            language=user_data.language,
        )
        db.add(user)
    db.commit()
    db.refresh(user)

    from app.services.referral_service import ReferralService

    ReferralService.attach_inviter(db, user, user_data.referral_code)

    # Signing up again within the minute keeps the code already in the inbox
    # rather than mailing another, or repeated signups would get around the
    # resend cooldown.
    if _may_send_code(user):
        _issue_verify_code(db, user)
    return user


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Login and receive JWT token",
)
@limiter.limit("5/minute")
def login(request: Request, credentials: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == credentials.email).first()

    if not user or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Checked after the password, so this answer is only ever given to someone
    # who already knows it - it never confirms to a stranger that an address
    # has signed up.
    if user.email_verified_at is None:
        now = datetime.utcnow()
        if not user.verify_code or not user.verify_code_expires_at or user.verify_code_expires_at < now:
            _issue_verify_code(db, user)
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="email_not_verified")

    access_token = create_access_token(data={"sub": str(user.id)})

    return TokenResponse(
        access_token=access_token,
        user=UserResponse.model_validate(user),
    )


# ---- Email verification ----

class VerifyEmailRequest(BaseModel):
    email: str
    code: str


class ResendVerificationRequest(BaseModel):
    email: str


def _issue_verify_code(db: Session, user: User) -> None:
    """Give the account a fresh code - new expiry, attempts back to zero - and mail it."""
    code = f"{secrets.randbelow(1_000_000):06d}"
    now = datetime.utcnow()
    user.verify_code = code
    user.verify_code_expires_at = now + VERIFY_CODE_TTL
    user.verify_code_sent_at = now
    user.verify_code_attempts = 0
    db.commit()
    send_verification_email(user.email, code, user.full_name, user.language)


def _may_send_code(user: User) -> bool:
    """Whether a minute has passed since the last code was mailed."""
    sent = user.verify_code_sent_at
    return sent is None or datetime.utcnow() - sent >= VERIFY_RESEND_COOLDOWN


_DEVICE_ID = re.compile(r"^[A-Za-z0-9-]{8,64}$")


def _device_id(request: Request) -> str | None:
    """The browser's random id, if it sent a well-formed one."""
    value = request.headers.get("X-Device-Id", "")
    return value if _DEVICE_ID.match(value) else None


def _open_verified_account(db: Session, user: User, device_id: str | None = None) -> bool:
    """Mark the address proven and give the account its opening credits.

    Returns whether this call did it. Every way of proving the address - the
    code, a password reset, Google - goes through here, and only the first one
    to arrive opens the account, so the credits can never be granted twice.
    """
    if user.email_verified_at is not None:
        return False
    user.email_verified_at = datetime.now(timezone.utc)
    user.verify_code = None
    user.verify_code_expires_at = None
    user.verify_code_attempts = 0
    db.commit()

    from app.services.credit_service import CreditService

    CreditService.open_account(db, user, device_id)
    return True


@router.post("/verify-email", response_model=TokenResponse, summary="Confirm the address and sign in")
@limiter.limit("10/minute")
def verify_email(
    request: Request,
    background_tasks: BackgroundTasks,
    body: VerifyEmailRequest,
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.email == body.email).first()
    if not user or user.email_verified_at is not None or not user.verify_code:
        raise HTTPException(status_code=400, detail="invalid_code")

    if user.verify_code_attempts >= MAX_VERIFY_ATTEMPTS:
        raise HTTPException(status_code=429, detail="too_many_attempts")

    if not user.verify_code_expires_at or user.verify_code_expires_at < datetime.utcnow():
        raise HTTPException(status_code=400, detail="code_expired")

    if not secrets.compare_digest(user.verify_code, body.code.strip()):
        user.verify_code_attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="invalid_code")

    _open_verified_account(db, user, _device_id(request))
    background_tasks.add_task(send_welcome_email, user.email, user.full_name, user.language)

    token = create_access_token(data={"sub": str(user.id)})
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/resend-verification", summary="Mail a new verification code")
@limiter.limit("3/minute")
def resend_verification(request: Request, body: ResendVerificationRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email).first()
    if user and user.email_verified_at is None and user.password_hash and _may_send_code(user):
        _issue_verify_code(db, user)
    # The same answer whatever the address is, so this cannot be used to find
    # out who has an account.
    return {"message": "If that address is waiting for a code, a new one has been sent."}


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get current user profile",
)
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Return the profile of the currently authenticated user.

    Also claims the weekly credit grant. This endpoint is where "the user showed
    up" is actually observable: the frontend calls it on load, whereas the login
    endpoint is only hit when a token expires, so someone using the product every
    day could go weeks without touching it. It already carried a lazy quota reset
    in exactly this shape, which the grant now replaces.
    """
    from app.services.credit_service import CreditService

    CreditService.claim_weekly_grant(db, current_user)
    return current_user


class ReferralResponse(BaseModel):
    code: str
    reward: int
    rewarded_count: int
    # How many accounts arrived through the link at all. Without this the panel
    # can only say "0 credits from 0 invites", which reads identically whether
    # nobody clicked the link, three people signed up and have not analysed yet,
    # or the reward is broken - and those need very different reactions.
    invited_count: int


@router.get(
    "/me/referral",
    response_model=ReferralResponse,
    summary="Get this user's invite code and how many invites have paid out",
)
def get_referral(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """The invite code, minted on first request.

    rewarded_count counts invites that actually paid - an account that signed up
    but never ran an analysis is not worth anything yet, and showing it as a
    pending win would only invite the question of when it pays.
    """
    from app.services.referral_service import ReferralService

    return ReferralResponse(
        code=ReferralService.get_or_create_code(db, current_user),
        reward=settings.CREDIT_REFERRAL,
        rewarded_count=ReferralService.count_rewarded(db, current_user),
        invited_count=ReferralService.count_invited(db, current_user),
    )


@router.patch(
    "/me",
    response_model=UserResponse,
    summary="Update user display name",
)
def update_profile(
    body: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update the authenticated user's display name."""
    current_user.full_name = body.full_name.strip()
    db.commit()
    db.refresh(current_user)
    return UserResponse.model_validate(current_user)


@router.post(
    "/me/password",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Change user password",
)
def change_password(
    body: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Change the authenticated user's password after verifying the current one."""
    if not verify_password(body.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    if body.current_password == body.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from current password",
        )

    current_user.password_hash = hash_password(body.new_password)
    db.commit()
    return None


@router.delete(
    "/me",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete own account and all associated data",
)
def delete_account(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Permanently deletes the authenticated user and all their CVs and analyses (cascade)."""
    db.delete(current_user)
    db.commit()
    return None


@router.get("/me/export", summary="Export all user data as JSON")
def export_user_data(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns a JSON snapshot of all the user's analyses for download."""
    from app.models.cv import CV
    from datetime import datetime, timezone

    cvs = db.query(CV).filter(CV.user_id == current_user.id).all()

    analyses_data = []
    for cv in cvs:
        a = cv.analysis_result
        if a:
            analyses_data.append({
                "cv_filename": cv.original_filename,
                "uploaded_at": cv.uploaded_at.isoformat() if cv.uploaded_at else None,
                "target_domain": cv.target_domain,
                "overall_score": a.overall_score,
                "ats_score": a.ats_score,
                "keyword_score": a.keyword_score,
                "completeness_score": a.completeness_score,
                "experience_score": a.experience_score,
                "summary": a.summary,
                "strengths": a.strengths,
                "weaknesses": a.weaknesses,
                "ai_summary": a.ai_summary,
                "ai_suggestions": a.ai_suggestions,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            })

    # The fixed CV is personal data in the same sense as the CV itself.
    cv_fixes_data = [
        {
            "cv_filename": cv.original_filename,
            "template": cv.cv_fix.template,
            "document": cv.cv_fix.document,
            "created_at": cv.cv_fix.created_at.isoformat() if cv.cv_fix.created_at else None,
        }
        for cv in cvs
        if cv.cv_fix is not None and cv.cv_fix.status == "ready"
    ]

    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": {
            "full_name": current_user.full_name,
            "email": current_user.email,
            "plan_type": current_user.plan_type,
            "member_since": current_user.created_at.isoformat() if current_user.created_at else None,
        },
        "total_analyses": len(analyses_data),
        "analyses": analyses_data,
        "cv_fixes": cv_fixes_data,
    }


@router.post("/forgot-password", summary="Request password reset code")
@limiter.limit("3/minute")
def forgot_password(request: Request, body: ForgotPasswordRequest, db: Session = Depends(get_db)):
    from app.services.email_service import generate_reset_code, get_reset_code_expiry, send_reset_password_email

    user = db.query(User).filter(User.email == body.email).first()
    if not user:
        return {"message": "If that email exists, a reset code has been sent."}

    code = generate_reset_code()
    user.reset_code = code
    user.reset_code_expires_at = get_reset_code_expiry()
    user.reset_code_attempts = 0
    db.commit()

    send_reset_password_email(user.email, code, user.full_name, user.language)
    return {"message": "If that email exists, a reset code has been sent."}


@router.post("/verify-reset-code", summary="Verify password reset code")
@limiter.limit("10/minute")
def verify_reset_code(request: Request, body: VerifyResetCodeRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email).first()
    if not user or not user.reset_code:
        raise HTTPException(status_code=400, detail="Invalid or expired reset code.")

    if user.reset_code_attempts >= MAX_RESET_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Too many attempts. Please request a new code.")

    now = datetime.utcnow()
    if not user.reset_code_expires_at or user.reset_code_expires_at < now:
        raise HTTPException(status_code=400, detail="Reset code has expired. Please request a new one.")

    user.reset_code_attempts += 1
    db.commit()

    if user.reset_code != body.code.strip():
        remaining = MAX_RESET_ATTEMPTS - user.reset_code_attempts
        raise HTTPException(status_code=400, detail=f"Invalid code. {remaining} attempt(s) remaining.")

    return {"message": "Code verified.", "valid": True}


@router.post("/reset-password", summary="Set new password after code verification")
@limiter.limit("5/minute")
def reset_password(
    request: Request,
    background_tasks: BackgroundTasks,
    body: ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    from app.auth.hashing import check_password_history, update_password_history

    user = db.query(User).filter(User.email == body.email).first()
    if not user or not user.reset_code:
        raise HTTPException(status_code=400, detail="Invalid or expired reset code.")

    if user.reset_code_attempts >= MAX_RESET_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Too many attempts. Please request a new code.")

    now = datetime.utcnow()
    if not user.reset_code_expires_at or user.reset_code_expires_at < now:
        raise HTTPException(status_code=400, detail="Reset code has expired. Please request a new one.")

    if user.reset_code != body.code.strip():
        user.reset_code_attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid code.")

    if check_password_history(body.new_password, user.password_history):
        raise HTTPException(status_code=400, detail="You cannot reuse one of your last 3 passwords.")

    user.password_history = update_password_history(user.password_hash, user.password_history)
    user.password_hash = hash_password(body.new_password)
    user.password_changed_at = now
    user.reset_code = None
    user.reset_code_expires_at = None
    user.reset_code_attempts = 0
    db.commit()

    # The reset code went to the inbox, so this proves the address as well as
    # the code from signup would have - and it replaced whatever password was
    # typed at signup.
    if _open_verified_account(db, user, _device_id(request)):
        background_tasks.add_task(send_welcome_email, user.email, user.full_name, user.language)

    return {"message": "Password updated successfully. Please log in with your new password."}


# ---- Google OAuth ----

class GoogleAuthRequest(BaseModel):
    access_token: str = Field(..., min_length=20, max_length=2048)
    full_name: str | None = Field(None, min_length=2, max_length=150)
    # Only the email signup carried this, so anyone who followed an invite link
    # and then chose "Continue with Google" - the easier of the two buttons -
    # was recorded as having arrived on their own. The invite was lost at that
    # click and the inviter could never be paid for it.
    referral_code: str | None = Field(None, max_length=12)


@router.post("/google", summary="Sign in or register with Google")
@limiter.limit("10/minute")
def google_auth(request: Request, body: GoogleAuthRequest, db: Session = Depends(get_db)):
    """
    Frontend-first Google OAuth flow.
    1. Frontend sends Google access token obtained via useGoogleLogin popup.
    2. Backend verifies it by calling Google's userinfo endpoint.
    3. If new user and no full_name provided, returns {status: needs_name}.
    4. Second call with full_name creates the account.
    """
    import requests as _requests

    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=503, detail="Google login henüz yapılandırılmamış.")

    try:
        resp = _requests.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {body.access_token}"},
            timeout=5,
        )
    except Exception:
        raise HTTPException(status_code=400, detail="Geçersiz Google kimlik bilgisi.")

    if resp.status_code != 200:
        raise HTTPException(status_code=400, detail="Geçersiz Google kimlik bilgisi.")

    idinfo = resp.json()

    email: str = idinfo.get("email", "")
    google_id: str = idinfo.get("sub", "")
    if not google_id:
        raise HTTPException(status_code=400, detail="Geçersiz Google kimlik bilgisi.")
    suggested_name: str = idinfo.get("name", "")

    if not email or not idinfo.get("email_verified"):
        raise HTTPException(status_code=400, detail="Google tarafından doğrulanmış bir email gereklidir.")

    user = db.query(User).filter(User.email == email).first()

    if user:
        if not user.google_id and user.email_verified_at is None:
            # An email signup that never entered its code. Google has just
            # proven the address, so the account becomes a Google account. The
            # password goes: whoever chose it never showed they own the inbox.
            user.google_id = google_id
            user.password_hash = None
            db.commit()
            _open_verified_account(db, user, _device_id(request))
            token = create_access_token(data={"sub": str(user.id)})
            return TokenResponse(access_token=token, user=UserResponse.model_validate(user))
        if not user.google_id:
            # Existing email/password account
            raise HTTPException(
                status_code=409,
                detail="Bu email şifreyle kayıtlı. Lütfen şifrenizle giriş yapın.",
            )
        # Existing Google user — issue JWT
        token = create_access_token(data={"sub": str(user.id)})
        return TokenResponse(access_token=token, user=UserResponse.model_validate(user))

    # Brand-new user
    if not body.full_name or not body.full_name.strip():
        # Step 1 of 2: ask the frontend to show the name form
        return {"status": "needs_name", "suggested_name": suggested_name}

    # Step 2 of 2: create account
    new_user = User(
        full_name=body.full_name.strip(),
        email=email,
        password_hash=None,
        google_id=google_id,
        role="user",
        # Google only hands over addresses it has verified (checked above).
        email_verified_at=datetime.now(timezone.utc),
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Same opening balance as an email signup. Without this a Google account
    # starts at zero credits and cannot run a single analysis.
    from app.services.credit_service import CreditService
    from app.services.referral_service import ReferralService

    CreditService.open_account(db, new_user, _device_id(request))

    # And the same invite handling, for the same reason: a signup route that
    # forgets who sent the visitor makes the whole referral scheme unreliable in
    # a way nobody can see from the outside.
    ReferralService.attach_inviter(db, new_user, body.referral_code)

    token = create_access_token(data={"sub": str(new_user.id)})
    return TokenResponse(access_token=token, user=UserResponse.model_validate(new_user))
