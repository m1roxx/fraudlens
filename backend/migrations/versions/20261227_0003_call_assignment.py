"""the analyst a call is assigned to

Revision ID: 0003
Revises: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("calls", sa.Column("assignee_id", sa.String(length=36), nullable=True))
    op.add_column("calls", sa.Column("assignee_name", sa.String(length=200), nullable=True))
    op.create_index("ix_calls_assignee_id", "calls", ["assignee_id"])


def downgrade() -> None:
    op.drop_index("ix_calls_assignee_id", table_name="calls")
    op.drop_column("calls", "assignee_name")
    op.drop_column("calls", "assignee_id")
