"""
Central model registry - imports all models so SQLAlchemy and Alembic
can discover them through Base.metadata.

Import this module wherever you need all models registered
(e.g., in main.py or alembic/env.py).
"""

from app.models.user import User
from app.models.cv import CV
from app.models.analysis import AnalysisResult
from app.models.suggestion import Suggestion
from app.models.skill import Skill
from app.models.extracted_skill import ExtractedSkill
from app.models.role_profile import RoleProfile
from app.models.career_recommendation import CareerRecommendation
from app.models.admin_log import AdminLog
from app.models.job_description import JobDescription
from app.models.cv_jd_match import CVJDMatch
from app.models.cover_letter import CoverLetter
from app.models.credit_transaction import CreditTransaction
from app.models.cv_fix import CvFix
from app.models.paytr_order import PaytrOrder

__all__ = [
    "User",
    "CV",
    "AnalysisResult",
    "Suggestion",
    "Skill",
    "ExtractedSkill",
    "RoleProfile",
    "CareerRecommendation",
    "AdminLog",
    "JobDescription",
    "CVJDMatch",
    "CoverLetter",
    "CreditTransaction",
    "CvFix",
    "PaytrOrder",
]
