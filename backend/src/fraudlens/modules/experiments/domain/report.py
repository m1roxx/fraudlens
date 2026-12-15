from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class ModelResult:
    id: str
    f1: float
    roc_auc: float
    eer: float
    delay_sec: float


@dataclass(frozen=True, slots=True)
class StreamingPoint:
    window_sec: float
    f1: float
    delay_sec: float


@dataclass(frozen=True, slots=True)
class ExperimentsReport:
    # True while the numbers are placeholders and not experimental results.
    synthetic: bool
    models: tuple[ModelResult, ...]
    streaming: tuple[StreamingPoint, ...]


class ExperimentsSource(Protocol):
    async def load(self) -> ExperimentsReport: ...
