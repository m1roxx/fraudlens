"""The method itself: from the channels of a recording to the risk after every utterance."""

import re
import shutil
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from fraudlens.modules.analyses.domain.analysis import AnalysisResult
from fraudlens.modules.analyses.events import Segment
from fraudlens.modules.analyses.infrastructure.speech_text.audio import (
    SAMPLE_RATE,
    TOOLS,
    Samples,
    mixed,
    read_channels,
)
from fraudlens.modules.analyses.infrastructure.speech_text.sides import two_sides
from fraudlens.modules.analyses.infrastructure.speech_text.text_risk import CallRisk, TextRiskModel, plain
from fraudlens.modules.analyses.infrastructure.speech_text.utterances import Interval, utterances
from fraudlens.shared.domain.errors import Invalid

# From this risk on the calls module predicts fraud.
ALERT = 0.5
# Added to both ends of an utterance: the first and the last sound are easily cut off.
MARGIN_SEC = 0.1


class Recognizer(Protocol):
    def speech(self, channel: Samples) -> list[Interval]:
        """Where somebody speaks, in seconds."""
        ...

    def transcribe(self, utterance: Samples) -> tuple[str, str]:
        """The text for a reader, with punctuation, and the plain text for the classifier."""
        ...


@dataclass(frozen=True, slots=True)
class _Utterance:
    start: float
    end: float
    speaker: str | None
    channel: Samples


class Pipeline:
    def __init__(self, recognizer: Recognizer, text_model: TextRiskModel) -> None:
        self._recognizer, self._text_model = recognizer, text_model

    def run(self, recording: Path, language_hint: str | None, stop: threading.Event) -> AnalysisResult:
        """Analyses the recording; gives up between two utterances once ``stop`` is set."""
        channels = read_channels(recording)
        duration = len(channels[0]) / SAMPLE_RATE
        call = CallRisk(self._text_model)
        segments: list[Segment] = []
        risks: list[float] = []
        said: list[str] = []
        heard_until, alert_at = 0.0, None
        for utterance in self._utterances(channels):
            if stop.is_set():
                raise RuntimeError("The analysis was stopped.")
            text, words = self._transcribe(utterance)
            if not plain(words):
                continue  # noise taken for speech
            risk = call.add(words)
            # The sides may speak at once: this risk is known only when the longest utterance so far ends.
            heard_until = max(heard_until, utterance.end)
            if alert_at is None and risk >= ALERT:
                alert_at = round(heard_until, 2)
            segments.append(
                Segment(
                    offset_sec=round(utterance.start, 2),
                    speaker=utterance.speaker,
                    text=text or words,
                    risk=risk,
                )
            )
            risks.append(risk)
            said.append(words)
        if not segments:
            raise Invalid("No speech was recognised in the recording.")
        # An alert raised during the call is not taken back, so the call keeps its highest risk.
        highest = max(risks)
        return AnalysisResult(
            duration_sec=max(1, round(duration)),
            language=language_hint or detect_language(" ".join(said)),
            scenario=None,
            text_score=highest,
            audio_score=None,
            spoof_score=None,
            fused_score=highest,
            detection_delay_sec=alert_at,
            transcript=tuple(segments),
        )

    def _utterances(self, channels: list[Samples]) -> list[_Utterance]:
        """The utterances of all channels in the order in which they begin."""
        speech = [self._recognizer.speech(channel) for channel in channels]
        speakers: tuple[str | None, ...] = ("caller", "callee")
        if len(channels) == 2:
            if sides := two_sides(channels, speech):
                speech = sides
            else:
                channels = [mixed(channels)]
                speech = [self._recognizer.speech(channels[0])]
        if len(channels) == 1:
            speakers = (None,)
        found = [
            _Utterance(start, end, speaker, channel)
            for speaker, channel, intervals in zip(speakers, channels, speech, strict=True)
            for start, end in utterances(intervals)
        ]
        return sorted(found, key=lambda utterance: utterance.start)

    def _transcribe(self, utterance: _Utterance) -> tuple[str, str]:
        start = max(0, round((utterance.start - MARGIN_SEC) * SAMPLE_RATE))
        end = round((utterance.end + MARGIN_SEC) * SAMPLE_RATE)
        return self._recognizer.transcribe(utterance.channel[start:end])


def detect_language(words: str) -> str:
    """By the share of words with a letter that Russian does not have.

    About six in ten words of Kazakh speech have one. The borders come from transcripts of synthetic calls.
    """
    spoken = plain(words).split()
    share = sum(bool(re.search("[әғқңөұүһі]", word)) for word in spoken) / max(1, len(spoken))
    return "ru" if share < 0.03 else "mixed" if share < 0.5 else "kk"


def load_pipeline(speech_model: Path | None, text_model: Path | None, device: str) -> Pipeline:
    """Loads the models from the paths of the settings; says what is missing."""
    if speech_model is None or not (speech_model / "config.json").is_file():
        raise ValueError(f"FRAUDLENS_SPEECH_MODEL is not the folder of the speech model: {speech_model}.")
    if text_model is None or not text_model.is_file():
        raise ValueError(f"FRAUDLENS_TEXT_MODEL is not the file of the text model: {text_model}.")
    if missing := [tool for tool in TOOLS if shutil.which(tool) is None]:
        raise ValueError(f"The analyser `text` needs {' and '.join(missing)} on the PATH.")
    risk_model = TextRiskModel.load(text_model)
    # Last, because it takes longest and needs the packages of the `speech` extra.
    from fraudlens.modules.analyses.infrastructure.speech_text.gigaam import GigaAM

    return Pipeline(GigaAM(speech_model, device), risk_model)
