from sqlalchemy import Column, DateTime, String, Table, Text

from fraudlens.shared.infrastructure.db import metadata

analyses = Table(
    "analyses",
    metadata,
    Column("id", String(36), primary_key=True),
    Column("file_name", String(255), nullable=False),
    Column("audio_key", String(100), nullable=False),
    Column("requested_by", String(36), nullable=False, index=True),
    Column("analyzer", String(50), nullable=False),
    Column("language_hint", String(10)),
    Column("status", String(20), nullable=False, index=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("finished_at", DateTime(timezone=True)),
    Column("call_id", String(20)),
    Column("error", Text),
)
