from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum

from fraudlens.modules.calls.events import CallReviewed
from fraudlens.shared.domain.actor import Actor
from fraudlens.shared.domain.errors import Invalid
from fraudlens.shared.domain.events import Aggregate

# A call is predicted to be fraud when the fused probability reaches this value.
FRAUD_THRESHOLD = 0.5


class CallLanguage(StrEnum):
    RU = "ru"
    KK = "kk"
    MIXED = "mixed"


class Scenario(StrEnum):
    BANK = "bank"
    POLICE = "police"
    OPERATOR = "operator"
    GOVERNMENT = "government"
    NONE = "none"


class Verdict(StrEnum):
    FRAUD = "fraud"
    LEGIT = "legit"


class ReviewStatus(StrEnum):
    PENDING = "pending"
    CONFIRMED_FRAUD = "confirmed_fraud"
    CONFIRMED_LEGIT = "confirmed_legit"


class Speaker(StrEnum):
    CALLER = "caller"
    CALLEE = "callee"


@dataclass(frozen=True, slots=True)
class Scores:
    """Fraud probabilities per modality and after fusion."""

    text: float
    audio: float
    spoof: float
    fused: float

    def __post_init__(self) -> None:
        for name in ("text", "audio", "spoof", "fused"):
            value = getattr(self, name)
            if not 0.0 <= value <= 1.0:
                raise Invalid(f"The {name} score must be between 0 and 1, got {value}.")

    @property
    def verdict(self) -> Verdict:
        return Verdict.FRAUD if self.fused >= FRAUD_THRESHOLD else Verdict.LEGIT


@dataclass(frozen=True, slots=True)
class TranscriptSegment:
    offset_sec: float
    speaker: Speaker
    text: str
    flagged: bool = False


@dataclass(frozen=True, slots=True)
class Reviewer:
    id: str
    name: str


@dataclass
class Call(Aggregate):
    id: str
    started_at: datetime
    duration_sec: int
    language: CallLanguage
    scenario: Scenario
    scores: Scores
    detection_delay_sec: float | None
    transcript: tuple[TranscriptSegment, ...] = ()
    review_status: ReviewStatus = ReviewStatus.PENDING
    reviewed_by: Reviewer | None = None
    # Known for the synthetic corpus only; never leaves the API.
    ground_truth: Verdict | None = None
    # Set for calls that came from an uploaded recording.
    uploaded_by: str | None = None
    audio_key: str | None = None
    analyzer: str | None = None
    predicted: Verdict = field(init=False)

    def __post_init__(self) -> None:
        self.predicted = self.scores.verdict
        if self.duration_sec < 0:
            raise Invalid("The duration cannot be negative.")
        if self.predicted is Verdict.LEGIT:
            # No alert is raised for a call the model considers legitimate.
            self.detection_delay_sec = None

    def review(self, label: Verdict, *, by: Actor) -> None:
        """An analyst confirms or rejects the verdict; a later review replaces an earlier one."""
        self.review_status = (
            ReviewStatus.CONFIRMED_FRAUD if label is Verdict.FRAUD else ReviewStatus.CONFIRMED_LEGIT
        )
        self.reviewed_by = Reviewer(id=by.id, name=by.name)
        self.record(
            CallReviewed(
                call_id=self.id,
                label=label.value,
                reviewer_id=by.id,
                reviewer_name=by.name,
                uploaded_by=self.uploaded_by,
            )
        )
