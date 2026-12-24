from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum

from fraudlens.modules.analyses.events import AnalysisCompleted, AnalysisFailed, Segment
from fraudlens.shared.domain.errors import Conflict, UnsupportedMedia
from fraudlens.shared.domain.events import Aggregate

AUDIO_SUFFIXES = frozenset({".wav", ".mp3", ".ogg", ".opus", ".flac", ".m4a", ".webm"})
LANGUAGE_HINTS = frozenset({"ru", "kk", "mixed"})


class AnalysisStatus(StrEnum):
    QUEUED = "queued"
    PROCESSING = "processing"
    DONE = "done"
    FAILED = "failed"


@dataclass(frozen=True, slots=True)
class AnalysisResult:
    """What an analyser returns for one recording.

    An analyser never makes up what it has no model for: it returns None, and
    ``fused_score`` rests on the other scores.
    """

    duration_sec: int
    language: str
    scenario: str | None
    text_score: float
    audio_score: float | None
    spoof_score: float | None
    fused_score: float
    detection_delay_sec: float | None
    transcript: tuple[Segment, ...]


def audio_suffix(file_name: str) -> str:
    """Extension of an uploaded file, checked against the supported formats."""
    suffix = "." + file_name.rsplit(".", 1)[-1].lower() if "." in file_name else ""
    if suffix not in AUDIO_SUFFIXES:
        supported = ", ".join(sorted(s.lstrip(".") for s in AUDIO_SUFFIXES))
        raise UnsupportedMedia(f"Unsupported audio format. Supported: {supported}.")
    return suffix


@dataclass
class Analysis(Aggregate):
    """The job of analysing one uploaded recording."""

    id: str
    file_name: str
    audio_key: str
    requested_by: str
    analyzer: str
    created_at: datetime
    language_hint: str | None = None
    status: AnalysisStatus = AnalysisStatus.QUEUED
    finished_at: datetime | None = None
    call_id: str | None = None
    error: str | None = None

    @property
    def is_finished(self) -> bool:
        return self.status in (AnalysisStatus.DONE, AnalysisStatus.FAILED)

    def start(self, analyzer: str) -> None:
        # A job taken again after a crash of the worker is already `processing`.
        if self.is_finished:
            raise Conflict("The analysis is already finished.")
        self.status = AnalysisStatus.PROCESSING
        # The worker has settings of its own. A result of the stub must never be shown as a real one.
        self.analyzer = analyzer

    def complete(self, result: AnalysisResult, *, now: datetime) -> None:
        if self.status is not AnalysisStatus.PROCESSING:
            raise Conflict("Only an analysis in progress can be completed.")
        self.status = AnalysisStatus.DONE
        self.finished_at = now
        self.record(
            AnalysisCompleted(
                analysis_id=self.id,
                requested_by=self.requested_by,
                audio_key=self.audio_key,
                analyzer=self.analyzer,
                completed_at=now,
                duration_sec=result.duration_sec,
                language=result.language,
                scenario=result.scenario,
                text_score=result.text_score,
                audio_score=result.audio_score,
                spoof_score=result.spoof_score,
                fused_score=result.fused_score,
                detection_delay_sec=result.detection_delay_sec,
                transcript=result.transcript,
            )
        )

    def attach_call(self, call_id: str) -> None:
        self.call_id = call_id

    def fail(self, reason: str, *, now: datetime) -> None:
        if self.is_finished:
            raise Conflict("The analysis is already finished.")
        self.status = AnalysisStatus.FAILED
        self.finished_at = now
        self.error = reason
        self.record(
            AnalysisFailed(
                analysis_id=self.id, requested_by=self.requested_by, file_name=self.file_name, reason=reason
            )
        )
