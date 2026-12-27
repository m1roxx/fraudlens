from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum

from fraudlens.modules.calls.events import CallAssigned, CallReviewed
from fraudlens.shared.domain.actor import Actor, Role
from fraudlens.shared.domain.errors import Invalid
from fraudlens.shared.domain.events import Aggregate

# A call is predicted to be fraud when the fused probability reaches this value.
FRAUD_THRESHOLD = 0.5

# The roles that work with calls. Administrators manage the accounts and open no calls.
CALL_ROLES = (Role.ANALYST, Role.MANAGER)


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


def _check_unit_interval(what: str, value: float | None) -> None:
    if value is not None and not 0.0 <= value <= 1.0:
        raise Invalid(f"{what} must be between 0 and 1, got {value}.")


@dataclass(frozen=True, slots=True)
class Scores:
    """Fraud risk per modality and after fusion. None: there was no model for that modality."""

    text: float
    audio: float | None
    spoof: float | None
    fused: float

    def __post_init__(self) -> None:
        for name in ("text", "audio", "spoof", "fused"):
            _check_unit_interval(f"The {name} score", getattr(self, name))

    @property
    def verdict(self) -> Verdict:
        return Verdict.FRAUD if self.fused >= FRAUD_THRESHOLD else Verdict.LEGIT


@dataclass(frozen=True, slots=True)
class TranscriptSegment:
    offset_sec: float
    # None: both sides of the call share one channel and cannot be told apart.
    speaker: Speaker | None
    text: str
    flagged: bool = False
    # Fraud risk of the call up to and including this utterance; None if it was not calculated.
    risk: float | None = None

    def __post_init__(self) -> None:
        _check_unit_interval("The risk of an utterance", self.risk)


@dataclass(frozen=True, slots=True)
class Reviewer:
    id: str
    name: str


@dataclass(frozen=True, slots=True)
class Assignee:
    """The analyst who has to review a call; the name is kept as it was at the assignment."""

    id: str
    name: str


@dataclass
class Call(Aggregate):
    id: str
    started_at: datetime
    duration_sec: int
    language: CallLanguage
    # None: the analyser does not determine the scenario.
    scenario: Scenario | None
    scores: Scores
    detection_delay_sec: float | None
    transcript: tuple[TranscriptSegment, ...] = ()
    review_status: ReviewStatus = ReviewStatus.PENDING
    reviewed_by: Reviewer | None = None
    assignee: Assignee | None = None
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

    def is_open_to(self, actor: Actor) -> bool:
        """Managers open every call, an analyst only the assigned and the uploaded ones."""
        if actor.is_manager:
            return True
        if actor.role is not Role.ANALYST:
            return False
        return self.uploaded_by == actor.id or (self.assignee is not None and self.assignee.id == actor.id)

    def assign(self, assignee: Assignee | None, *, by: Actor) -> None:
        """Gives the call to an analyst; None takes it back."""
        by.require(Role.MANAGER)
        changed = assignee is not None and (self.assignee is None or self.assignee.id != assignee.id)
        self.assignee = assignee
        if assignee is not None and changed:
            self.record(CallAssigned(call_id=self.id, assignee_id=assignee.id, assigned_by=by.name))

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
