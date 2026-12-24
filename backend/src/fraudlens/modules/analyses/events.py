"""Events the analyses module publishes. Other modules may import this file only."""

from dataclasses import dataclass
from datetime import datetime

from fraudlens.shared.domain.events import Event


@dataclass(frozen=True, slots=True, kw_only=True)
class Segment:
    """One utterance of the transcript."""

    offset_sec: float
    # None: both sides of the call share one channel and cannot be told apart.
    speaker: str | None
    text: str
    # The utterance contains a key fraud phrase.
    flagged: bool = False
    # Fraud risk of the call up to and including this utterance; None if it is not calculated.
    risk: float | None = None


@dataclass(frozen=True, kw_only=True)
class AnalysisCompleted(Event):
    analysis_id: str
    requested_by: str
    audio_key: str
    analyzer: str
    completed_at: datetime
    duration_sec: int
    language: str
    scenario: str | None
    text_score: float
    audio_score: float | None
    spoof_score: float | None
    fused_score: float
    detection_delay_sec: float | None
    transcript: tuple[Segment, ...]


@dataclass(frozen=True, kw_only=True)
class AnalysisFailed(Event):
    analysis_id: str
    requested_by: str
    file_name: str
    reason: str
