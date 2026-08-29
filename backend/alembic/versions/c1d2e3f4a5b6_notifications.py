"""Minimum-viable in-app notifications (Phase 1B)."""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'c1d2e3f4a5b6'
down_revision: Union[str, None] = 'b8d9e0f1a2c3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('notifications_v1',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('tenant_id', sa.String(length=80), nullable=False),
        sa.Column('recipient', sa.String(length=200), nullable=False),
        sa.Column('event_type', sa.String(length=80), nullable=False),
        sa.Column('resource_type', sa.String(length=60), nullable=True),
        sa.Column('resource_id', sa.String(length=80), nullable=True),
        sa.Column('message_ar', sa.Text(), nullable=False),
        sa.Column('message_en', sa.Text(), nullable=False),
        sa.Column('read_at', sa.DateTime(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=False))
    op.create_index('ix_notifications_v1_tenant_id', 'notifications_v1', ['tenant_id'])
    op.create_index('ix_notifications_v1_recipient', 'notifications_v1', ['recipient'])
    op.create_index('ix_notifications_v1_event_type', 'notifications_v1', ['event_type'])
    op.create_index('ix_notifications_v1_resource_id', 'notifications_v1', ['resource_id'])
    op.create_index('ix_notifications_v1_created_at', 'notifications_v1', ['created_at'])


def downgrade() -> None:
    op.drop_table('notifications_v1')
