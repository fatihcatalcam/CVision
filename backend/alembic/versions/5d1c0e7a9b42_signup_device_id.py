"""users.signup_device_id - the browser an account was opened in

Revision ID: 5d1c0e7a9b42
Revises: f2a3b4c5d6e7
Create Date: 2026-12-22 00:00:00.000000

One person opened four Gmail accounts to take the free credits four times.
The site keeps a random id in the browser; the first account opened with it
gets the opening credits and later ones start at zero.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '5d1c0e7a9b42'
down_revision: Union[str, None] = 'f2a3b4c5d6e7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('users', sa.Column('signup_device_id', sa.String(length=64), nullable=True))
    op.create_index('ix_users_signup_device_id', 'users', ['signup_device_id'])


def downgrade() -> None:
    op.drop_index('ix_users_signup_device_id', table_name='users')
    op.drop_column('users', 'signup_device_id')
