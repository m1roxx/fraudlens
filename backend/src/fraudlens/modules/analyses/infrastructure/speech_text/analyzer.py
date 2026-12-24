import asyncio
import threading
from collections.abc import Callable
from pathlib import Path
from typing import TYPE_CHECKING

from fraudlens.modules.analyses.domain.analysis import AnalysisResult

if TYPE_CHECKING:
    from fraudlens.modules.analyses.infrastructure.speech_text.pipeline import Pipeline


class SpeechTextAnalyzer:
    """Recognises the speech and estimates the risk from the transcript alone.

    There is no acoustic model and no detector of synthetic speech yet, so their
    scores stay empty, and the final risk equals the risk of the text.
    """

    name = "text"

    def __init__(self, load_pipeline: "Callable[[], Pipeline]") -> None:
        self._load_pipeline = load_pipeline
        self._pipeline: Pipeline | None = None
        # The models take gigabytes and a whole GPU: one recording at a time.
        self._in_use = threading.Lock()

    async def load(self) -> None:
        await asyncio.to_thread(self._ready)

    async def analyze(self, audio: Path, *, language_hint: str | None) -> AnalysisResult:
        stop = threading.Event()
        try:
            return await asyncio.to_thread(self._analyze, audio, language_hint, stop)
        finally:
            # A thread cannot be cancelled: after a timeout it is told to finish on its own.
            stop.set()

    def _ready(self) -> "Pipeline":
        if self._pipeline is None:
            try:
                self._pipeline = self._load_pipeline()
            except ModuleNotFoundError as error:
                raise RuntimeError(
                    f"The analyser `text` needs {error.name}: install it with `uv sync --extra speech`."
                ) from error
        return self._pipeline

    def _analyze(self, audio: Path, language_hint: str | None, stop: threading.Event) -> AnalysisResult:
        with self._in_use:
            return self._ready().run(audio, language_hint, stop)
