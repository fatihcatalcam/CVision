"""
PaytrOrder - a credit pack someone started paying for through PayTR.

Lemon Squeezy carried the buyer and the pack inside its own order and handed
them back in the webhook. PayTR does not: its callback says only which order,
whether it was paid and how much was collected. So the order is written here
before the buyer is sent to pay, and the callback looks it up by merchant_oid.

status: pending -> paid | failed | underpaid. A row is never deleted; it is
the record of what was charged for what.
"""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class PaytrOrder(Base):
    __tablename__ = "paytr_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    # Ours, sent to PayTR and echoed back. Alphanumeric, at most 64 characters.
    merchant_oid: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    # SET NULL, not CASCADE: sale records must be kept for three years even if
    # the account is deleted. What is left names nobody.
    user_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    credits: Mapped[int] = mapped_column(Integer, nullable=False)
    # What we asked for, in kuruş.
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
    # What PayTR says it collected, in kuruş, from the callback.
    total_amount: Mapped[int | None] = mapped_column(Integer, nullable=True)
    failed_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    test_mode: Mapped[bool] = mapped_column(default=False, nullable=False)
    # The buyer's confirmation of the sales terms, before PayTR is asked for a
    # form. The seller has to be able to prove it.
    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    terms_version: Mapped[str | None] = mapped_column(String(32), nullable=True)
    # PayTR's form for this order, so a reload shows the same one.
    token: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
