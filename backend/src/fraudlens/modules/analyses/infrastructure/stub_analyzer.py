import asyncio
import contextlib
import hashlib
import wave
from pathlib import Path
from random import Random

from fraudlens.modules.analyses.domain.analysis import AnalysisResult
from fraudlens.modules.analyses.infrastructure.synthetic import synthesize


class StubAnalyzer:
    """Stands in for the models until they exist.

    It does NOT listen to the recording: the scores and the transcript are a
    scripted synthetic call chosen by the hash of the file, so the same file
    always gives the same result. Only the duration of a WAV file is real.
    """

    name = "stub"

    async def load(self) -> None:
        pass

    async def analyze(self, audio: Path, *, language_hint: str | None) -> AnalysisResult:
        return await asyncio.to_thread(self._analyze, audio, language_hint)

    def _analyze(self, audio: Path, language_hint: str | None) -> AnalysisResult:
        digest = hashlib.sha256()
        with audio.open("rb") as file:
            while chunk := file.read(1024 * 1024):
                digest.update(chunk)
        rng = Random(int.from_bytes(digest.digest()[:8]))  # noqa: S311 - not for security
        result, _ = synthesize(rng, language=language_hint, duration_sec=_wav_duration(audio))
        return result


def _wav_duration(audio: Path) -> int | None:
    with contextlib.suppress(wave.Error, EOFError, OSError), wave.open(str(audio), "rb") as recording:
        return max(1, round(recording.getnframes() / recording.getframerate()))
    return None
