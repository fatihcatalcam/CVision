"""paytr_orders - when the buyer accepted the sales terms, and which version

Revision ID: f2a3b4c5d6e7
Revises: e1f2a3b4c5d6
Create Date: 2026-12-14 00:00:00.000000

With PayTR we are the seller, and proving that the buyer confirmed the advance
information before paying is on us. Sale records are kept for three years, so
deleting an account now only removes the link to it, not the order.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f2a3b4c5d6e7'
down_revision: Union[str, None] = 'e1f2a3b4c5d6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('paytr_orders', sa.Column('terms_accepted_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('paytr_orders', sa.Column('terms_version', sa.String(length=32), nullable=True))
    op.add_column('paytr_orders', sa.Column('token', sa.String(length=255), nullable=True))
    with op.batch_alter_table('paytr_orders') as batch:
        batch.alter_column('user_id', existing_type=sa.Integer(), nullable=True)
    if op.get_context().dialect.name == 'postgresql':  # SQLite leaves it unnamed
        op.execute('ALTER TABLE paytr_orders DROP CONSTRAINT IF EXISTS paytr_orders_user_id_fkey')
        op.create_foreign_key(
            'paytr_orders_user_id_fkey', 'paytr_orders', 'users', ['user_id'], ['id'],
            ondelete='SET NULL',
        )


def downgrade() -> None:
    # Orders of deleted accounts stay; only the rule for new deletions reverts.
    if op.get_context().dialect.name == 'postgresql':
        op.execute('ALTER TABLE paytr_orders DROP CONSTRAINT IF EXISTS paytr_orders_user_id_fkey')
        op.create_foreign_key(
            'paytr_orders_user_id_fkey', 'paytr_orders', 'users', ['user_id'], ['id'],
            ondelete='CASCADE',
        )
    op.drop_column('paytr_orders', 'token')
    op.drop_column('paytr_orders', 'terms_version')
    op.drop_column('paytr_orders', 'terms_accepted_at')
