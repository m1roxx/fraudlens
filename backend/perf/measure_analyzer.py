"""Measures the analyser ``text`` on this computer: speed, latency of an utterance and memory.

    uv run --extra speech python perf/measure_analyzer.py recordings/*.wav [--device cpu] [--live]

The models come from FRAUDLENS_SPEECH_MODEL and FRAUDLENS_TEXT_MODEL. Nothing heavy should run at the
same time. macOS slows programs down in low power mode and when the screen is off.
"""

import argparse
import json
import platform
import resource
import statistics
import sys
import threading
import time
from pathlib import Path

import torch

from fraudlens.modules.analyses.infrastructure.speech_text.audio import SAMPLE_RATE, Samples
from fraudlens.modules.analyses.infrastructure.speech_text.gigaam import GigaAM
from fraudlens.modules.analyses.infrastructure.speech_text.pipeline import Pipeline
from fraudlens.modules.analyses.infrastructure.speech_text.text_risk import CallRisk, TextRiskModel
from fraudlens.modules.analyses.infrastructure.speech_text.utterances import Interval
from fraudlens.shared.infrastructure.settings import Settings


class Stopwatch:
    """The recogniser of the pipeline that notes how long every call takes."""

    def __init__(self, recognizer: GigaAM, *, live: bool) -> None:
        self._recognizer, self._live = recognizer, live
        self.finding_speech = 0.0
        self.utterances: list[tuple[float, float]] = []  # its length and the time to recognise it

    def speech(self, channel: Samples) -> list[Interval]:
        start = time.perf_counter()
        found = self._recognizer.speech(channel)
        self.finding_speech += time.perf_counter() - start
        return found

    def transcribe(self, utterance: Samples) -> tuple[str, str]:
        length = len(utterance) / SAMPLE_RATE
        if self._live:
            time.sleep(length)  # in a call the models rest while the utterance is being said
        start = time.perf_counter()
        text = self._recognizer.transcribe(utterance)
        self.utterances.append((length, time.perf_counter() - start))
        return text


def percentile(values: list[float], share: float) -> float:
    return sorted(values)[min(len(values) - 1, round(share * (len(values) - 1)))]


def main() -> None:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("recordings", type=Path, nargs="+")
    parser.add_argument("--device", default="auto", help="mps, cuda, cpu or auto")
    parser.add_argument("--live", action="store_true", help="wait for every utterance as long as it lasts")
    arguments = parser.parse_args()
    settings = Settings()
    if settings.speech_model is None or settings.text_model is None:
        sys.exit("Set FRAUDLENS_SPEECH_MODEL and FRAUDLENS_TEXT_MODEL.")

    start = time.perf_counter()
    recognizer = GigaAM(settings.speech_model, arguments.device)
    loading = time.perf_counter() - start
    text_model = TextRiskModel.load(settings.text_model)
    watch = Stopwatch(recognizer, live=arguments.live)
    pipeline = Pipeline(watch, text_model)

    audio = spent = 0.0
    said: list[list[str]] = []
    for recording in arguments.recordings:
        start = time.perf_counter()
        result = pipeline.run(recording, None, threading.Event())
        spent += time.perf_counter() - start
        audio += result.duration_sec
        said.append([segment.text for segment in result.transcript])

    start = time.perf_counter()
    for call in said:
        risk = CallRisk(text_model)
        for utterance in call:
            risk.add(utterance)
    scoring = time.perf_counter() - start

    by_length = {
        f"{shortest}-{longest} s": round(1000 * statistics.median(times))
        for shortest, longest in ((0, 2), (2, 4), (4, 8), (8, 16))
        if (times := [spent for length, spent in watch.utterances if shortest < length <= longest])
    }
    lengths = [length for length, _ in watch.utterances]
    latencies = [1000 * latency for _, latency in watch.utterances]
    if arguments.live:
        spent -= sum(lengths)
    recognition = sum(latencies) / 1000
    peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / (1 if sys.platform == "darwin" else 1 / 1024)
    report = {
        "computer": f"{platform.platform()}, Python {platform.python_version()}, torch {torch.__version__}",
        "device": arguments.device,
        "recordings": len(arguments.recordings),
        "minutes of audio": round(audio / 60, 1),
        "loading the speech model, s": round(loading, 1),
        "analysis, s": round(spent, 1),
        "of it finding speech, s": round(watch.finding_speech, 1),
        "of it recognition, s": round(recognition, 1),
        "of it all the rest, s": round(spent - watch.finding_speech - recognition, 1),
        "analysis, times faster than the call": round(audio / spent, 1),
        "utterances": len(lengths),
        "length of an utterance, median and longest, s": [
            round(statistics.median(lengths), 1),
            round(max(lengths), 1),
        ],
        "recognition of an utterance, median / 95% / longest, ms": [
            round(statistics.median(latencies)),
            round(percentile(latencies, 0.95)),
            round(max(latencies)),
        ],
        "median by the length of the utterance, ms": by_length,
        "risk after an utterance, ms": round(1000 * scoring / len(lengths), 2),
        "peak resident memory, GB": round(peak / 1024**3, 2),
    }
    if torch.backends.mps.is_available():
        report["memory of the GPU at the end, GB"] = round(torch.mps.driver_allocated_memory() / 1024**3, 2)
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
