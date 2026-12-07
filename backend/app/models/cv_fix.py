"""
CvFix model - the paid "fix my CV and download it" result for one CV.

The AI splits the CV into a structured document and proposes cards (rewrites
and questions). The person then accepts, dismisses or answers the cards and
edits the document; every edit is saved back here. The PDF is rendered in the
browser from `document`, so nothing file-shaped is stored.

One row per CV: buying the fix again would only repeat the same AI call, so a
second request reopens this row instead of charging twice. `status` is
"processing" while the paid AI call runs - inserting that row before charging
is what stops a double click from paying twice.
"""

from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class CvFix(Base):
    __tablename__ = "cv_fixes"
    __table_args__ = (UniqueConstraint("cv_id", name="uq_cv_fixes_cv_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    cv_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("cvs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="processing")
    language: Mapped[str | None] = mapped_column(String(5), nullable=True)
    # What the AI first returned - kept for support and a later "start over".
    original: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # The document as the person has it now.
    document: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    # Cards with their state: [{...card, status, answer}]
    suggestions: Mapped[list | None] = mapped_column(JSON, nullable=True)
    template: Mapped[str] = mapped_column(
        String(20), nullable=False, default="modern", server_default="modern"
    )
    answer_calls: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    # False while the fix is an account's free preview: two cards open, the
    # rest locked, no download. Unlocking sets it. Fixes from before previews
    # existed were all paid up front, hence the server default.
    paid: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=true()
    )
    # Optional photo for the templates, a small JPEG/PNG data URL. Kept apart
    # from `document` so autosave does not send it again on every edit, and it
    # never goes to the AI.
    photo: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    cv: Mapped["CV"] = relationship("CV", back_populates="cv_fix")

    def __repr__(self) -> str:
        return f"<CvFix(id={self.id}, cv_id={self.cv_id}, status='{self.status}')>"
