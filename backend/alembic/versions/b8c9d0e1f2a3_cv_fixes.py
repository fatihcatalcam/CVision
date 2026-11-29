"""cv_fixes - the paid "fix my CV and download it" result, one per CV

Revision ID: b8c9d0e1f2a3
Revises: a7b8c9d0e1f2
Create Date: 2026-11-29 00:00:00.000000

People read the report and then fixed their CV somewhere else; the paid steps
(job match, cover letter) were almost never used. This table backs a paid step
right after the report: the AI splits the CV into a structured document plus
suggestion cards, the person reviews them in an editor and downloads a PDF that
is rendered in the browser from `document`.

cv_id is unique: a second purchase would only repeat the same AI call, so the
endpoint reopens the existing row instead. The row is inserted as "processing"
before the credits are taken, so two requests for the same CV cannot both pay.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b8c9d0e1f2a3'
down_revision: Union[str, None] = 'a7b8c9d0e1f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'cv_fixes',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('cv_id', sa.Integer(), sa.ForeignKey('cvs.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False),
        sa.Column('language', sa.String(length=5), nullable=True),
        sa.Column('original', sa.JSON(), nullable=True),
        sa.Column('document', sa.JSON(), nullable=True),
        sa.Column('suggestions', sa.JSON(), nullable=True),
        sa.Column('template', sa.String(length=20), nullable=False, server_default='modern'),
        sa.Column('answer_calls', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint('cv_id', name='uq_cv_fixes_cv_id'),
    )
    op.create_index('ix_cv_fixes_cv_id', 'cv_fixes', ['cv_id'])
    op.create_index('ix_cv_fixes_user_id', 'cv_fixes', ['user_id'])


def downgrade() -> None:
    op.drop_index('ix_cv_fixes_user_id', table_name='cv_fixes')
    op.drop_index('ix_cv_fixes_cv_id', table_name='cv_fixes')
    op.drop_table('cv_fixes')
