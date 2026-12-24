"""outputs an analyser may not have, risk after every utterance

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

NOW_OPTIONAL = (
    ("calls", "scenario", sa.String(length=20)),
    ("calls", "score_audio", sa.Float()),
    ("calls", "score_spoof", sa.Float()),
    ("transcript_segments", "speaker", sa.String(length=10)),
)


def upgrade() -> None:
    for table, column, type_ in NOW_OPTIONAL:
        op.alter_column(table, column, existing_type=type_, nullable=True)
    op.add_column("transcript_segments", sa.Column("risk", sa.Float(), nullable=True))


def downgrade() -> None:
    # Stops with an error while calls without these values exist: there is nothing honest to fill them with.
    for table, column, type_ in NOW_OPTIONAL:
        op.alter_column(table, column, existing_type=type_, nullable=False)
    op.drop_column("transcript_segments", "risk")
