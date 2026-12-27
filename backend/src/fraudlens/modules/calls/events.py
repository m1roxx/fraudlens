"""Events the calls module publishes. Other modules may import this file only."""

from dataclasses import dataclass

from fraudlens.shared.domain.events import Event


@dataclass(frozen=True, kw_only=True)
class CallRegistered(Event):
    """A call produced by the analysis of an uploaded recording has entered the corpus."""

    call_id: str
    analysis_id: str
    uploaded_by: str
    predicted: str
    fused_score: float


@dataclass(frozen=True, kw_only=True)
class CallAssigned(Event):
    """An analyst got a call to review. Not published when a call is taken back."""

    call_id: str
    assignee_id: str
    assigned_by: str


@dataclass(frozen=True, kw_only=True)
class CallReviewed(Event):
    call_id: str
    label: str
    reviewer_id: str
    reviewer_name: str
    uploaded_by: str | None
