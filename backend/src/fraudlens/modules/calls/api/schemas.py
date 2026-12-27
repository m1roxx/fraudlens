from datetime import datetime
from typing import Self

from fraudlens.modules.calls.domain.call import Call, CallLanguage, ReviewStatus, Scenario, Speaker, Verdict
from fraudlens.shared.api.schemas import ApiModel


class ScoresOut(ApiModel):
    text: float
    audio: float | None
    spoof: float | None
    fused: float


class AssigneeOut(ApiModel):
    id: str
    name: str


class CallSummaryOut(ApiModel):
    id: str
    started_at: datetime
    duration_sec: int
    language: CallLanguage
    scenario: Scenario | None
    scores: ScoresOut
    predicted: Verdict
    detection_delay_sec: float | None
    review_status: ReviewStatus
    assignee: AssigneeOut | None


class TranscriptSegmentOut(ApiModel):
    offset_sec: float
    speaker: Speaker | None
    text: str
    flagged: bool
    risk: float | None


class CallDetailOut(CallSummaryOut):
    transcript: list[TranscriptSegmentOut]
    reviewed_by: str | None
    has_recording: bool

    @classmethod
    def from_call(cls, call: Call) -> Self:
        summary = CallSummaryOut.model_validate(call).model_dump()
        return cls(
            **summary,
            transcript=[TranscriptSegmentOut.model_validate(segment) for segment in call.transcript],
            reviewed_by=call.reviewed_by.name if call.reviewed_by else None,
            has_recording=call.audio_key is not None,
        )


class CallPageOut(ApiModel):
    items: list[CallSummaryOut]
    total: int
    page: int
    page_size: int


class AnalystWorkloadOut(ApiModel):
    id: str
    name: str
    pending: int
    total: int


class AssignmentIn(ApiModel):
    # Required, so that an empty body does not take the call back by accident.
    assignee_id: str | None


class ReviewIn(ApiModel):
    label: Verdict
