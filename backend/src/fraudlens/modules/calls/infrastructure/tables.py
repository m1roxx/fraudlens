from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Sequence,
    String,
    Table,
    Text,
)

from fraudlens.shared.infrastructure.db import metadata

# Numbers of the call ids: C-1000, C-1001, ...
call_number_seq = Sequence("call_number_seq", start=1000, metadata=metadata)

calls = Table(
    "calls",
    metadata,
    Column("id", String(20), primary_key=True),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("duration_sec", Integer, nullable=False),
    Column("language", String(10), nullable=False, index=True),
    # Empty when the analyser had no model for it.
    Column("scenario", String(20)),
    Column("score_text", Float, nullable=False),
    Column("score_audio", Float),
    Column("score_spoof", Float),
    Column("score_fused", Float, nullable=False),
    Column("predicted", String(10), nullable=False),
    Column("detection_delay_sec", Float),
    Column("review_status", String(20), nullable=False, index=True),
    # The reviewer's name is kept as it was at the time of the review.
    Column("reviewed_by_id", String(36)),
    Column("reviewed_by_name", String(200)),
    # The analyst who has to review the call. Empty: nobody is assigned.
    Column("assignee_id", String(36), index=True),
    Column("assignee_name", String(200)),
    Column("ground_truth", String(10)),
    Column("uploaded_by", String(36)),
    Column("audio_key", String(100)),
    Column("analyzer", String(50)),
)

transcript_segments = Table(
    "transcript_segments",
    metadata,
    Column("call_id", String(20), ForeignKey("calls.id", ondelete="CASCADE"), primary_key=True),
    Column("position", Integer, primary_key=True),
    Column("offset_sec", Float, nullable=False),
    Column("speaker", String(10)),
    Column("text", Text, nullable=False),
    Column("flagged", Boolean, nullable=False),
    Column("risk", Float),
)

Index("ix_calls_started_at_id", calls.c.started_at.desc(), calls.c.id)
