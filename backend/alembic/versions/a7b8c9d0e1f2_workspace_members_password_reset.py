"""Project membership visibility and password reset tokens."""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'a7b8c9d0e1f2'
down_revision: Union[str, tuple[str, str], None] = ('508b9e50613d', 'f25b9a107e31')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.create_table('project_members_v1',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('tenant_id', sa.String(length=80), nullable=False),
        sa.Column('project_id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('access', sa.String(length=30), nullable=False, server_default='viewer'),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.UniqueConstraint('project_id', 'user_id', name='uq_project_member_v1'))
    op.create_index('ix_project_members_v1_tenant_id', 'project_members_v1', ['tenant_id'])
    op.create_index('ix_project_members_v1_project_id', 'project_members_v1', ['project_id'])
    op.create_index('ix_project_members_v1_user_id', 'project_members_v1', ['user_id'])
    op.create_table('password_reset_tokens_v1',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('expires_at', sa.DateTime(), nullable=False),
        sa.Column('used', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.UniqueConstraint('token_hash'))
    op.create_index('ix_password_reset_tokens_v1_user_id', 'password_reset_tokens_v1', ['user_id'])
    op.create_index('ix_password_reset_tokens_v1_token_hash', 'password_reset_tokens_v1', ['token_hash'], unique=True)
    op.create_index('ix_password_reset_tokens_v1_expires_at', 'password_reset_tokens_v1', ['expires_at'])
    op.create_index('ix_password_reset_tokens_v1_used', 'password_reset_tokens_v1', ['used'])

def downgrade() -> None:
    op.drop_table('password_reset_tokens_v1')
    op.drop_table('project_members_v1')
