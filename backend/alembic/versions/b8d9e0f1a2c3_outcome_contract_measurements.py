"""Add measurable outcome contracts and KPI measurements."""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'b8d9e0f1a2c3'
down_revision: Union[str, tuple[str, str], None] = 'a7b8c9d0e1f2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.create_table('outcome_contracts_v10',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('tenant_id', sa.String(length=80), nullable=False),
        sa.Column('case_id', sa.Integer(), nullable=False),
        sa.Column('outcome_name', sa.String(length=250), nullable=False),
        sa.Column('metric_name', sa.String(length=160), nullable=False),
        sa.Column('baseline_value', sa.Float(), nullable=True),
        sa.Column('target_value', sa.Float(), nullable=True),
        sa.Column('unit', sa.String(length=40), nullable=False, server_default='unit'),
        sa.Column('owner', sa.String(length=200), nullable=False),
        sa.Column('review_cadence', sa.String(length=30), nullable=False, server_default='monthly'),
        sa.Column('status', sa.String(length=30), nullable=False, server_default='active'),
        sa.Column('created_at', sa.DateTime(), nullable=False),
        sa.Column('updated_at', sa.DateTime(), nullable=False))
    op.create_index('ix_outcome_contracts_v10_tenant_id','outcome_contracts_v10',['tenant_id'])
    op.create_index('ix_outcome_contracts_v10_status','outcome_contracts_v10',['status'])
    op.create_index('ix_outcome_contracts_v10_case_id','outcome_contracts_v10',['case_id'],unique=True)
    op.create_table('outcome_measurements_v10',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('tenant_id', sa.String(length=80), nullable=False),
        sa.Column('contract_id', sa.Integer(), nullable=False),
        sa.Column('value', sa.Float(), nullable=False),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('measured_at', sa.DateTime(), nullable=False),
        sa.Column('recorded_by', sa.String(length=200), nullable=False))
    op.create_index('ix_outcome_measurements_v10_tenant_id','outcome_measurements_v10',['tenant_id'])
    op.create_index('ix_outcome_measurements_v10_contract_id','outcome_measurements_v10',['contract_id'])
    op.create_index('ix_outcome_measurements_v10_measured_at','outcome_measurements_v10',['measured_at'])

def downgrade() -> None:
    op.drop_table('outcome_measurements_v10')
    op.drop_table('outcome_contracts_v10')
