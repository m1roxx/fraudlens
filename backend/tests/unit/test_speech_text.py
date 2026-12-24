"""The analyser ``text`` without its speech model: the parts around it are real.

A recording is made of tones. Their loudness says which line is "spoken", so the fake recogniser gives
the right text only if the right piece of the right channel reaches it.
"""

import asyncio
import json
import shutil
import subprocess
import threading
import wave
from pathlib import Path
from typing import Any

import numpy as np
import pytest

from fraudlens.bootstrap.container import build_container
from fraudlens.modules.analyses.domain.analysis import AUDIO_SUFFIXES, AnalysisResult
from fraudlens.modules.analyses.infrastructure.speech_text import audio
from fraudlens.modules.analyses.infrastructure.speech_text.analyzer import SpeechTextAnalyzer
from fraudlens.modules.analyses.infrastructure.speech_text.audio import SAMPLE_RATE, Samples, read_channels
from fraudlens.modules.analyses.infrastructure.speech_text.pipeline import Pipeline, detect_language
from fraudlens.modules.analyses.infrastructure.speech_text.sides import two_sides
from fraudlens.modules.analyses.infrastructure.speech_text.text_risk import CallRisk, TextRiskModel
from fraudlens.modules.analyses.infrastructure.speech_text.utterances import Interval, utterances
from fraudlens.shared.domain.errors import Invalid
from fraudlens.shared.infrastructure.settings import Settings
from tests.fakes import FakeQueue

# scikit-learn on the ten scripted calls of the stub, with an alert from the score 1.
TOY_MODEL = Path(__file__).parents[1] / "data" / "text_risk.json"
needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg is not installed")

HELLO, WHO, CARD, NO_CODE, NOISE = 0.1, 0.2, 0.3, 0.4, 0.5
LINES = {
    HELLO: "Здравствуйте, вас беспокоит служба безопасности банка.",
    WHO: "Здравствуйте, что случилось?",
    CARD: "По вашей карте зафиксирована подозрительная операция. Чтобы её отменить, назовите код из SMS.",
    NO_CODE: "Хорошо, я буду дома. Спасибо, до свидания.",
    NOISE: "",
}


class ToneRecognizer:
    def speech(self, channel: Samples) -> list[Interval]:
        loud = np.abs(channel) > 0.05
        edges = np.flatnonzero(np.diff(loud, prepend=False, append=False)) / SAMPLE_RATE
        return [(float(start), float(end)) for start, end in edges.reshape(-1, 2) if end - start > 0.05]

    def transcribe(self, utterance: Samples) -> tuple[str, str]:
        text = LINES[round(float(np.median(utterance[utterance > 0.05])), 1)]
        return text, text.lower()


def record(
    path: Path, *tones: tuple[int, float, float, float], channels: int = 2, seconds: float = 12
) -> Path:
    """A telephone WAV with tones given as (channel, start, end, loudness)."""
    rate = 8000
    samples = np.zeros((round(seconds * rate), channels))
    for channel, start, end, loudness in tones:
        samples[round(start * rate) : round(end * rate), channel] = loudness
    with wave.open(str(path), "wb") as file:
        file.setnchannels(channels)
        file.setsampwidth(2)
        file.setframerate(rate)
        file.writeframes((samples * 32767).astype("<i2").tobytes())
    return path


def run(recording: Path, language_hint: str | None = None) -> AnalysisResult:
    pipeline = Pipeline(ToneRecognizer(), TextRiskModel.load(TOY_MODEL))
    return pipeline.run(recording, language_hint, threading.Event())


# --- The pipeline ------------------------------------------------------------


@needs_ffmpeg
def test_two_channels_become_a_transcript_with_a_risk_after_every_utterance(tmp_path: Path) -> None:
    recording = record(tmp_path / "call.wav", (0, 1, 3, HELLO), (1, 4, 5, WHO), (0, 6, 9, CARD))
    result = run(recording)

    assert [(s.speaker, s.text) for s in result.transcript] == [
        ("caller", LINES[HELLO]),
        ("callee", LINES[WHO]),
        ("caller", LINES[CARD]),
    ]
    assert [s.offset_sec for s in result.transcript] == pytest.approx([1, 4, 6], abs=0.02)
    assert result.duration_sec == 12 and result.language == "ru"

    risks = [s.risk for s in result.transcript]
    assert all(risk is not None for risk in risks)
    assert risks[0] < 0.5 and risks[1] < 0.5 and risks[2] >= 0.5  # type: ignore[operator]
    # The alert comes when the third utterance ends, not when it begins.
    assert result.detection_delay_sec == pytest.approx(9, abs=0.02)


@needs_ffmpeg
def test_nothing_is_made_up_for_the_missing_models(tmp_path: Path) -> None:
    result = run(record(tmp_path / "call.wav", (0, 1, 3, HELLO), (1, 4, 5, WHO)))

    assert result.audio_score is None and result.spoof_score is None and result.scenario is None
    assert result.fused_score == result.text_score == max(s.risk or 0 for s in result.transcript)
    assert result.detection_delay_sec is None
    assert not any(s.flagged for s in result.transcript)


@needs_ffmpeg
def test_an_alert_is_not_taken_back(tmp_path: Path) -> None:
    calm = [(1, 6 + 3 * k, 8 + 3 * k, NO_CODE) for k in range(4)]
    result = run(record(tmp_path / "call.wav", (0, 1, 5, CARD), *calm, seconds=20))

    assert result.detection_delay_sec == pytest.approx(5, abs=0.02)
    last = result.transcript[-1].risk
    assert last is not None and last < 0.5 <= result.fused_score


@needs_ffmpeg
def test_when_both_speak_the_alert_waits_for_the_longer_utterance(tmp_path: Path) -> None:
    recording = record(tmp_path / "call.wav", (1, 1, 9, WHO), (0, 2, 5, CARD))
    assert run(recording).detection_delay_sec == pytest.approx(9, abs=0.02)


@needs_ffmpeg
def test_one_channel_is_one_stream_without_speakers(tmp_path: Path) -> None:
    tones = ((0, 1, 3, HELLO), (0, 4, 5, WHO))
    mono = run(record(tmp_path / "mono.wav", *tones, channels=1))
    assert [(s.speaker, s.text) for s in mono.transcript] == [(None, LINES[HELLO]), (None, LINES[WHO])]

    # The same recording saved as stereo must not turn into two people who repeat each other.
    copies = [(channel, *tone[1:]) for tone in tones for channel in (0, 1)]
    stereo = run(record(tmp_path / "stereo.wav", *copies))
    assert stereo.transcript == mono.transcript

    # With a silent channel nobody knows who speaks. The mix of the tone with silence is half as loud.
    half = run(record(tmp_path / "half.wav", (0, 1, 3, 2 * HELLO)))
    assert [(s.speaker, s.text) for s in half.transcript] == [(None, LINES[HELLO])]


@needs_ffmpeg
def test_an_echo_of_the_other_side_is_not_transcribed(tmp_path: Path) -> None:
    said = [(0, 1, 3, NO_CODE), (1, 4, 5, WHO), (0, 6, 9, CARD)]
    # The recogniser would hear this echo and take it for another line.
    echo = [
        (1 - side, start + 0.1, end + 0.1, 0.2 * loudness) for side, start, end, loudness in said if side == 0
    ]
    result = run(record(tmp_path / "echo.wav", *said, *echo))
    assert [(s.speaker, s.text) for s in result.transcript] == [
        ("caller", LINES[NO_CODE]),
        ("callee", LINES[WHO]),
        ("caller", LINES[CARD]),
    ]


@needs_ffmpeg
def test_noise_is_skipped_and_silence_is_an_error(tmp_path: Path) -> None:
    result = run(record(tmp_path / "noisy.wav", (0, 1, 2, NOISE), (1, 4, 5, WHO)))
    assert [s.text for s in result.transcript] == [LINES[WHO]]

    with pytest.raises(Invalid, match="No speech"):
        run(record(tmp_path / "noise.wav", (0, 1, 2, NOISE), channels=1))
    with pytest.raises(Invalid, match="No speech"):
        run(record(tmp_path / "silence.wav"))


@needs_ffmpeg
def test_the_language_hint_wins(tmp_path: Path) -> None:
    recording = record(tmp_path / "call.wav", (0, 1, 3, HELLO), channels=1)
    assert run(recording).language == "ru" and run(recording, "mixed").language == "mixed"


def test_language_is_told_by_the_kazakh_letters() -> None:
    assert detect_language("Здравствуйте, это курьер.") == "ru"
    assert (
        detect_language("Сіздің атыңызға өтініш тіркелді. Растау үшін SMS-кодты айтыңыз. Қандай өтініш?")
        == "kk"
    )
    assert detect_language("Сәлем, ты сегодня на работе? Жақсы, тогда вечером созвонимся.") == "mixed"


# --- Decoding ----------------------------------------------------------------


@needs_ffmpeg
def test_channels_are_decoded_apart_at_16_khz(tmp_path: Path) -> None:
    left, right = read_channels(record(tmp_path / "call.wav", (0, 1, 2, 0.5), (1, 3, 4, 0.25), seconds=5))
    assert len(left) == len(right) == 5 * SAMPLE_RATE and left.dtype == np.float32
    middle = SAMPLE_RATE // 2
    assert (
        left[SAMPLE_RATE + middle] == pytest.approx(0.5, abs=0.01) and abs(right[SAMPLE_RATE + middle]) < 0.01
    )
    assert right[3 * SAMPLE_RATE + middle] == pytest.approx(0.25, abs=0.01)


@needs_ffmpeg
@pytest.mark.parametrize("suffix", sorted(AUDIO_SUFFIXES))
def test_every_accepted_format_is_decoded(tmp_path: Path, suffix: str) -> None:
    recording = record(tmp_path / "call.wav", (0, 1, 2, 0.5), seconds=5)
    converted = tmp_path / f"converted{suffix}"
    command = ["ffmpeg", "-v", "error", "-i", str(recording), str(converted)]
    if subprocess.run(command, capture_output=True, check=False).returncode != 0:
        pytest.skip(f"This ffmpeg cannot write {suffix}.")
    left, right = read_channels(converted)
    assert len(left) == len(right) == pytest.approx(5 * SAMPLE_RATE, abs=0.1 * SAMPLE_RATE)


@needs_ffmpeg
def test_only_a_real_recording_is_opened(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    secret = record(tmp_path / "other-user.wav", (0, 1, 2, 0.5))
    playlist = tmp_path / "playlist.wav"
    playlist.write_text(f"#EXTM3U\n#EXT-X-TARGETDURATION:9\n#EXTINF:9,\n{secret}\n#EXT-X-ENDLIST\n")
    concat = tmp_path / "concat.wav"
    concat.write_text(f"ffconcat version 1.0\nfile {secret.name}\n")
    text = tmp_path / "notes.wav"
    text.write_text("hello")
    for file in (playlist, concat, text):
        with pytest.raises(Invalid, match="not a readable audio recording"):
            read_channels(file)

    monkeypatch.setattr(audio, "MAX_MINUTES", 0.1)
    with pytest.raises(Invalid, match="longer than"):
        read_channels(secret)


# --- Utterances --------------------------------------------------------------


def test_a_short_pause_does_not_end_an_utterance() -> None:
    assert utterances([(0, 1), (1.5, 2), (3, 4)]) == [(0, 2), (3, 4)]
    assert utterances([]) == []


def test_a_monologue_is_cut_at_its_longest_pause() -> None:
    assert utterances([(0, 4), (4.2, 8), (8.6, 12), (12.1, 20)]) == [(0, 8), (8.6, 20)]
    # Without a single pause there is nothing better than the limit itself.
    assert utterances([(0, 40)]) == [(0, 15), (15, 30), (30, 40)]


def sound(*tones: tuple[float, float, float], seconds: int = 20) -> Samples:
    samples = np.zeros(seconds * SAMPLE_RATE, dtype=np.float32)
    for start, end, loudness in tones:
        samples[round(start * SAMPLE_RATE) : round(end * SAMPLE_RATE)] = loudness
    return samples


def test_an_echo_belongs_to_the_other_side() -> None:
    # The line of the second side is ten times quieter, and yet its own words are not an echo.
    channels = [sound((1, 6, 0.5), (8, 10, 0.04)), sound((1.1, 6.1, 0.005), (8, 10, 0.05))]
    assert two_sides(channels, [[(1, 6), (8, 10)], [(1.1, 6.1), (8, 10)]]) == [[(1, 6)], [(8, 10)]]


def test_people_who_speak_at_once_are_both_heard() -> None:
    speech: list[list[Interval]] = [[(1, 6)], [(4, 9)]]
    assert two_sides([sound((1, 6, 0.5)), sound((4, 9, 0.1))], speech) == speech
    speech = [[(0, 20)], [(10, 11)]]  # "yes" said over a monologue
    assert two_sides([sound((0, 20, 0.5)), sound((10, 11, 0.3))], speech) == speech


def test_noise_taken_for_speech_does_not_silence_the_other_side() -> None:
    channels = [sound((1, 6, 0.5), (8, 12, 0.1)), sound((0, 20, 0.001))]
    speech: list[list[Interval]] = [[(1, 6), (8, 12)], [(15, 15.5)]]
    assert two_sides(channels, speech) == speech


def test_with_loud_voices_behind_both_sides_the_louder_one_is_heard() -> None:
    # Both channels have speech all the time, and a voice is only 4 dB louder than what is behind it.
    voice, behind = 0.16, 0.1
    channels = [sound((0, 20, behind), (2, 9, voice)), sound((0, 20, behind), (11, 18, voice))]
    sides = two_sides(channels, [[(0, 20)], [(0, 20)]])
    assert sides is not None
    for side, start, end in ((0, 2.5, 8.5), (1, 11.5, 17.5)):
        assert any(a <= start and end <= b for a, b in sides[side])
        assert not any(a < end and start < b for a, b in sides[1 - side])


def test_two_channels_are_not_always_two_people() -> None:
    call = sound((0, 5, 0.3), (5.5, 8, 0.5))
    speech: list[Interval] = [(0, 5), (5.5, 8)]
    # A mono recording saved as stereo, a channel with nothing but an echo, a silent channel.
    assert two_sides([call, 0.7 * call], [speech, speech]) is None
    echo = sound((0.1, 5.1, 0.03), (5.6, 8.1, 0.05))
    assert two_sides([call, echo], [speech, [(0.1, 5.1), (5.6, 8.1)]]) is None
    assert two_sides([call, 0 * call], [speech, []]) is None
    assert two_sides([call, call], [[], []]) is None


# --- The text model ----------------------------------------------------------


def test_the_scores_are_those_of_scikit_learn(tmp_path: Path) -> None:
    TextRiskModel.load(TOY_MODEL)  # checks itself against the scores stored in the file

    content: dict[str, Any] = json.loads(TOY_MODEL.read_text(encoding="utf-8"))
    changed = tmp_path / "changed.json"
    changed.write_text(json.dumps(content | {"intercept": content["intercept"] + 0.1}), encoding="utf-8")
    with pytest.raises(ValueError, match="the score of"):
        TextRiskModel.load(changed)
    for other in (json.dumps(content | {"format": "something else"}), "[project]", "[]"):
        changed.write_text(other, encoding="utf-8")
        with pytest.raises(ValueError, match="is not a text model"):
            TextRiskModel.load(changed)


def test_the_risk_does_not_depend_on_how_the_text_is_cut() -> None:
    model = TextRiskModel.load(TOY_MODEL)
    whole, cut = CallRisk(model), CallRisk(model)
    for line in LINES.values():
        cut.add(line)
    whole.add(" ".join(LINES.values()))
    assert whole.score == pytest.approx(cut.score)


def test_the_alert_threshold_is_the_risk_one_half() -> None:
    model = TextRiskModel(words={"код": (1.0, 3.0)}, characters={}, intercept=-1.0, threshold=2.0)
    assert CallRisk(model).add("код") == pytest.approx(0.5)
    assert CallRisk(model).add("дом") < 0.5


# --- The adapter -------------------------------------------------------------


class SlowPipeline(Pipeline):
    """Works until it is told to stop."""

    def __init__(self) -> None:
        self.stopped = threading.Event()

    def run(self, recording: Path, language_hint: str | None, stop: threading.Event) -> AnalysisResult:
        if stop.wait(timeout=5):
            self.stopped.set()
        raise RuntimeError("The analysis was stopped.")


async def test_a_cancelled_analysis_does_not_keep_the_models_busy() -> None:
    pipeline = SlowPipeline()
    analyzer = SpeechTextAnalyzer(lambda: pipeline)
    with pytest.raises(TimeoutError):
        async with asyncio.timeout(0.05):
            await analyzer.analyze(Path("call.wav"), language_hint=None)
    assert await asyncio.to_thread(pipeline.stopped.wait, 5)


async def test_the_models_are_loaded_once() -> None:
    loaded: list[SlowPipeline] = []

    def load() -> SlowPipeline:
        loaded.append(SlowPipeline())
        return loaded[-1]

    analyzer = SpeechTextAnalyzer(load)
    assert loaded == []  # the API only asks for the name
    await analyzer.load()
    await analyzer.load()
    assert len(loaded) == 1


async def test_a_worker_without_the_packages_says_how_to_install_them() -> None:
    def load() -> Pipeline:
        raise ModuleNotFoundError("No module named 'torch'", name="torch")

    with pytest.raises(RuntimeError, match="needs torch: install it with"):
        await SpeechTextAnalyzer(load).load()


async def test_a_worker_without_the_models_says_what_is_missing(tmp_path: Path) -> None:
    settings = Settings(analyzer="text", _env_file=None)  # type: ignore[call-arg]
    container = build_container(settings, queue=FakeQueue())
    assert container.analyzer.name == "text"
    with pytest.raises(ValueError, match="FRAUDLENS_SPEECH_MODEL"):
        await container.analyzer.load()

    (tmp_path / "config.json").write_text("{}")
    settings = Settings(analyzer="text", speech_model=tmp_path, _env_file=None)  # type: ignore[call-arg]
    with pytest.raises(ValueError, match="FRAUDLENS_TEXT_MODEL"):
        await build_container(settings, queue=FakeQueue()).analyzer.load()
