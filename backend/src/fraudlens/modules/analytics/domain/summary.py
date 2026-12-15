from dataclasses import dataclass
from datetime import date, datetime
from typing import Protocol

TIMELINE_DAYS = 14


@dataclass(frozen=True, slots=True)
class DayCount:
    date: date
    fraud: int
    legit: int


@dataclass(frozen=True, slots=True)
class Summary:
    total_calls: int
    fraud_detected: int
    pending_review: int
    reviewed: int
    avg_detection_delay_sec: float
    timeline: list[DayCount]
    scenarios: list[tuple[str, int]]
    languages: list[tuple[str, int]]


class CallStatistics(Protocol):
    """Read-only aggregates over the corpus of calls."""

    async def summary(self, *, now: datetime, days: int) -> Summary: ...
