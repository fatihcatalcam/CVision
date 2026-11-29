"""
CV model - represents an uploaded CV file and its extracted text.
Status lifecycle: pending → processing → completed → failed
Maps to FR4, FR5, FR6, FR7, FR19, FR21, FR22.
"""

from datetime import datetime
from sqlalchemy import String, Integer, Text, DateTime, ForeignKey, func, LargeBinary, Boolean
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class CV(Base):
    __tablename__ = "cvs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_type: Mapped[str] = mapped_column(String(10), nullable=False)  # "pdf" or "txt"
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)  # bytes
    # The raw upload, kept so files survive Render's ephemeral disk.
    #
    # Deferred, which is the whole point: three places actually read it (two
    # download routes and the PDF viewer) but as an ordinary column it was
    # fetched by EVERY query returning CV objects - the dashboard history, the
    # user's CV list, the data export, the recovery sweep, and the HQ content
    # list at 25 rows a page. A megabyte-sized blob crossed the network for
    # screens that only ever show a filename, which is what put egress over the
    # Supabase quota. Reading `cv.file_content` still works; it just costs a
    # separate SELECT of that one column, on the paths that genuinely want it.
    file_content: Mapped[bytes | None] = mapped_column(
        LargeBinary, nullable=True, deferred=True
    )
    extracted_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    target_domain: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # The full report was paid for at upload time ("Pro analysis"). Carried on
    # the CV because the purchase happens before the analysis exists, and the
    # background task that creates it needs to know. Charging the unlock again
    # afterwards could fail once the money is already taken.
    unlock_requested: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )

    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending"
    )  # pending, processing, completed, failed
    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    # ---- Anonymous analysis (claim-on-signup) ----
    # Set for CVs uploaded via the public /try flow before the visitor has an
    # account. Cleared when the CV is claimed onto a real user at signup.
    session_token: Mapped[str | None] = mapped_column(
        String(64), nullable=True, index=True
    )
    # Client IP recorded ONLY to enforce the anonymous per-IP daily limit; wiped
    # on claim and purged by the unclaimed-cleanup sweep.
    client_ip: Mapped[str | None] = mapped_column(String(64), nullable=True)

    # ---- Job recovery (Track 2) ----
    # Set to now() when the background task transitions the CV to "processing";
    # used by the startup sweep to detect interrupted runs.
    processing_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Times the startup sweep has re-queued this CV. Capped by MAX_JOB_RETRIES.
    retry_count: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )

    # Relationships
    owner: Mapped["User"] = relationship("User", back_populates="cvs")
    analysis_result: Mapped["AnalysisResult | None"] = relationship(
        "AnalysisResult", back_populates="cv", uselist=False, cascade="all, delete-orphan"
    )
    cv_fix: Mapped["CvFix | None"] = relationship(
        "CvFix", back_populates="cv", uselist=False, cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<CV(id={self.id}, filename='{self.original_filename}', status='{self.status}')>"
