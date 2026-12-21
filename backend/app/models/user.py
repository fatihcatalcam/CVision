"""
User model - represents registered users of the platform.
Supports 'user' and 'admin' roles.
Maps to FR1, FR2, FR3, FR16, FR25.
"""

from datetime import datetime, timezone
from sqlalchemy import String, Integer, DateTime, ForeignKey, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    google_id: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="user")  # "user" or "admin"
    plan_type: Mapped[str] = mapped_column(String(20), nullable=False, default="free")
    # UI language at sign-up ('tr', 'en', ...), used to pick the language of
    # transactional mail. NULL on accounts created before the column existed;
    # the email layer treats that as English.
    language: Mapped[str | None] = mapped_column(String(5), nullable=True)
    analysis_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    quota_reset_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    subscription_end_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    stripe_customer_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    lemon_subscription_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # Credit balance. A cached total - credit_transactions is the record of how
    # it got here, and the two must always agree (see CreditTransaction).
    credits: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # When the weekly grant was last handed out. The grant is claimed on login
    # rather than accrued by a job, so an account away for five weeks collects
    # one grant on its return, not five.
    credits_granted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # When this account started its one free CV fix preview. Kept on the user,
    # not the fix, so deleting the CV does not hand the preview back. Cleared
    # again if that preview failed.
    free_fix_used_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Referral. The code is generated on first request rather than at signup:
    # most accounts never open the invite screen, and a lazily-created code keeps
    # the migration from having to mint one for every existing row.
    referral_code: Mapped[str | None] = mapped_column(
        String(12), unique=True, nullable=True, index=True
    )
    referred_by_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    # Set when the inviter was paid for this account, so the reward can only
    # ever fire once no matter how the first analysis is retried.
    referral_rewarded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # The random id the browser sent when this account was opened. The first
    # account opened with an id gets the opening credits; later ones start at
    # zero, so one person cannot collect them again with a new address.
    signup_device_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    # Email ownership. An email/password signup stays NULL until the 6-digit
    # code it was mailed is entered, and cannot log in until then. Google
    # accounts and every account older than this column are verified.
    email_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    verify_code: Mapped[str | None] = mapped_column(String(10), nullable=True)
    verify_code_expires_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    verify_code_sent_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    verify_code_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reset_code: Mapped[str | None] = mapped_column(String(10), nullable=True)
    reset_code_expires_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    reset_code_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    password_changed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    password_history: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    # Relationships
    cvs: Mapped[list["CV"]] = relationship("CV", back_populates="owner", cascade="all, delete-orphan")
    job_descriptions: Mapped[list["JobDescription"]] = relationship(
        "JobDescription", back_populates="owner", cascade="all, delete-orphan"
    )
    credit_transactions: Mapped[list["CreditTransaction"]] = relationship(
        "CreditTransaction", back_populates="user", cascade="all, delete-orphan"
    )

    @property
    def free_fix_available(self) -> bool:
        """Whether the next CV fix of this account starts as a free preview."""
        return self.free_fix_used_at is None

    def __repr__(self) -> str:
        return f"<User(id={self.id}, email='{self.email}', role='{self.role}')>"
