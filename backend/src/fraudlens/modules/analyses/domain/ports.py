from pathlib import Path
from typing import Protocol

from fraudlens.modules.analyses.domain.analysis import Analysis, AnalysisResult


class AnalysisRepository(Protocol):
    async def get(self, analysis_id: str) -> Analysis | None: ...
    async def add(self, analysis: Analysis) -> None: ...
    async def update(self, analysis: Analysis) -> None: ...

    async def list_for_user(self, user_id: str) -> list[Analysis]:
        """The user's jobs, newest first."""
        ...

    async def list_unfinished(self) -> list[Analysis]: ...


class Analyzer(Protocol):
    """The fraud-detection method itself: the place where the models of the thesis plug in."""

    name: str

    async def analyze(self, audio: Path, *, language_hint: str | None) -> AnalysisResult: ...


class JobQueue(Protocol):
    """Hands an analysis over to the worker process."""

    async def enqueue(self, analysis_id: str) -> None: ...
