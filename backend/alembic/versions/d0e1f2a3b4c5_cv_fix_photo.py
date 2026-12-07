"""cv_fix photo - an optional photo for the CV templates

Revision ID: d0e1f2a3b4c5
Revises: c9d0e1f2a3b4
Create Date: 2026-12-07 00:00:00.000000

Turkish CVs often carry a photo, and the new templates have room for one.
cv_fixes.photo holds a small JPEG/PNG data URL (the browser sends a 480 px
JPEG). NULL means no photo, which is every existing fix.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd0e1f2a3b4c5'
down_revision: Union[str, None] = 'c9d0e1f2a3b4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('cv_fixes', sa.Column('photo', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('cv_fixes', 'photo')
