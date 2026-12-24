import secrets
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration from the environment; every variable starts with ``FRAUDLENS_``."""

    model_config = SettingsConfigDict(env_prefix="FRAUDLENS_", env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://fraudlens:fraudlens@localhost:5432/fraudlens"
    redis_url: str = "redis://localhost:6379/0"

    # Signs the access tokens. Without it a random key is made at start, so the
    # tokens stop working after a restart and differ between the API replicas.
    secret_key: str = Field(default_factory=lambda: secrets.token_urlsafe(48))
    token_ttl_minutes: int = 12 * 60

    storage_dir: Path = Path("var/audio")
    max_upload_mb: int = 50

    # `stub` returns a scripted result; `text` recognises the speech and scores the transcript.
    analyzer: str = "stub"
    # Only for the worker with the analyser `text`: the folder of the speech model, the file of the
    # text model, and where the speech model runs: mps (Apple), cuda, cpu or auto.
    speech_model: Path | None = None
    text_model: Path | None = None
    speech_device: str = "auto"
    # A JSON file with the real results replaces the placeholders of the Experiments page.
    experiments_file: Path | None = None
    # The exported text corpus for the Corpus page, `data/corpus.json` of the repository.
    corpus_file: Path | None = None

    cors_origins: list[str] = []
