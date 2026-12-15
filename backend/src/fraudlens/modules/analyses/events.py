"""Events the analyses module publishes. Other modules may import this file only."""

from dataclasses import dataclass
from datetime import datetime

from fraudlens.shared.domain.events import Event

# (offset in seconds, speaker, text, contains a key fraud phrase)
type Segment = tuple[float, str, str, bool]


@dataclass(frozen=True, kw_only=True)
class AnalysisCompleted(Event):
    analysis_id: str
    requested_by: str
    audio_key: str
    analyzer: str
    completed_at: datetime
    duration_sec: int
    language: str
    scenario: str
    text_score: float
    audio_score: float
    spoof_score: float
    fused_score: float
    detection_delay_sec: float | None
    transcript: tuple[Segment, ...]


@dataclass(frozen=True, kw_only=True)
class AnalysisFailed(Event):
    analysis_id: str
    requested_by: str
    file_name: str
    reason: str
