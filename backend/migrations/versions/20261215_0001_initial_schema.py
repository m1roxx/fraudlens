"""initial schema

Revision ID: 0001
Revises:
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Numbers of the call ids: C-1000, C-1001, ...
    op.execute(sa.schema.CreateSequence(sa.Sequence("call_number_seq", start=1000)))
    op.create_table(
        "analyses",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("file_name", sa.String(length=255), nullable=False),
        sa.Column("audio_key", sa.String(length=100), nullable=False),
        sa.Column("requested_by", sa.String(length=36), nullable=False),
        sa.Column("analyzer", sa.String(length=50), nullable=False),
        sa.Column("language_hint", sa.String(length=10), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("call_id", sa.String(length=20), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_analyses")),
    )
    op.create_index(op.f("ix_analyses_requested_by"), "analyses", ["requested_by"], unique=False)
    op.create_index(op.f("ix_analyses_status"), "analyses", ["status"], unique=False)
    op.create_table(
        "calls",
        sa.Column("id", sa.String(length=20), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("duration_sec", sa.Integer(), nullable=False),
        sa.Column("language", sa.String(length=10), nullable=False),
        sa.Column("scenario", sa.String(length=20), nullable=False),
        sa.Column("score_text", sa.Float(), nullable=False),
        sa.Column("score_audio", sa.Float(), nullable=False),
        sa.Column("score_spoof", sa.Float(), nullable=False),
        sa.Column("score_fused", sa.Float(), nullable=False),
        sa.Column("predicted", sa.String(length=10), nullable=False),
        sa.Column("detection_delay_sec", sa.Float(), nullable=True),
        sa.Column("review_status", sa.String(length=20), nullable=False),
        sa.Column("reviewed_by_id", sa.String(length=36), nullable=True),
        sa.Column("reviewed_by_name", sa.String(length=200), nullable=True),
        sa.Column("ground_truth", sa.String(length=10), nullable=True),
        sa.Column("uploaded_by", sa.String(length=36), nullable=True),
        sa.Column("audio_key", sa.String(length=100), nullable=True),
        sa.Column("analyzer", sa.String(length=50), nullable=True),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_calls")),
    )
    op.create_index(op.f("ix_calls_language"), "calls", ["language"], unique=False)
    op.create_index(op.f("ix_calls_review_status"), "calls", ["review_status"], unique=False)
    op.create_index(
        "ix_calls_started_at_id", "calls", [sa.literal_column("started_at DESC"), "id"], unique=False
    )
    op.create_table(
        "notifications",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("read", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notifications")),
    )
    op.create_index(op.f("ix_notifications_user_id"), "notifications", ["user_id"], unique=False)
    op.create_table(
        "users",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("organization", sa.String(length=200), server_default="", nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("password_hash", sa.String(length=200), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
        sa.UniqueConstraint("email", name=op.f("uq_users_email")),
    )
    op.create_table(
        "transcript_segments",
        sa.Column("call_id", sa.String(length=20), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("offset_sec", sa.Float(), nullable=False),
        sa.Column("speaker", sa.String(length=10), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("flagged", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["call_id"], ["calls.id"], name=op.f("fk_transcript_segments_call_id_calls"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("call_id", "position", name=op.f("pk_transcript_segments")),
    )


def downgrade() -> None:
    op.drop_table("transcript_segments")
    op.drop_table("users")
    op.drop_index(op.f("ix_notifications_user_id"), table_name="notifications")
    op.drop_table("notifications")
    op.drop_index("ix_calls_started_at_id", table_name="calls")
    op.drop_index(op.f("ix_calls_review_status"), table_name="calls")
    op.drop_index(op.f("ix_calls_language"), table_name="calls")
    op.drop_table("calls")
    op.drop_index(op.f("ix_analyses_status"), table_name="analyses")
    op.drop_index(op.f("ix_analyses_requested_by"), table_name="analyses")
    op.drop_table("analyses")
    op.execute(sa.schema.DropSequence(sa.Sequence("call_number_seq")))
