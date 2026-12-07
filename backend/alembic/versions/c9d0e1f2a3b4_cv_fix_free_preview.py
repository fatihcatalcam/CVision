"""cv_fix free preview - an account's first fix is free to look at, paid to unlock

Revision ID: c9d0e1f2a3b4
Revises: b8c9d0e1f2a3
Create Date: 2026-12-07 00:00:00.000000

In the first week of the paid fix, 13 of the 29 people who finished an
analysis pressed "fix my CV" and every one of them stopped at the paywall:
they were asked to pay before seeing anything. Now an account's first fix is
made for free with two suggestions open, and the rest unlock for the usual
price.

- cv_fixes.paid: False while the fix is a preview. Every existing fix was paid
  up front, so existing rows get True.
- users.free_fix_used_at: when the account used its preview. Kept on the user
  so deleting the CV does not hand it back. Accounts that already have a fix
  have seen the result, so they count as having used it.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c9d0e1f2a3b4'
down_revision: Union[str, None] = 'b8c9d0e1f2a3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('cv_fixes', sa.Column('paid', sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column('users', sa.Column('free_fix_used_at', sa.DateTime(timezone=True), nullable=True))
    op.execute(
        "UPDATE users SET free_fix_used_at = CURRENT_TIMESTAMP "
        "WHERE id IN (SELECT user_id FROM cv_fixes)"
    )


def downgrade() -> None:
    op.drop_column('users', 'free_fix_used_at')
    op.drop_column('cv_fixes', 'paid')
