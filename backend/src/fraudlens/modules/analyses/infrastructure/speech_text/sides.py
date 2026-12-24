"""Tells the two sides of a call apart when each of them has a channel."""

import numpy as np
from numpy.typing import NDArray

from fraudlens.modules.analyses.infrastructure.speech_text.audio import SAMPLE_RATE, Samples
from fraudlens.modules.analyses.infrastructure.speech_text.utterances import Interval

# A voice this much quieter than the other side is its echo. Loud voices behind both sides are taken for
# speech all the time; then the second limit leaves nearly every moment to the louder side alone.
LIMITS_DB = (6.0, 1.0)
# Shorter pieces are not worth recognising: the end of an echo or a click.
SHORTEST_SEC = 0.1

_FRAMES_PER_SEC = 25


def two_sides(channels: list[Samples], speech: list[list[Interval]]) -> list[list[Interval]] | None:
    """The speech of each side; None if the two channels are not two sides of a call.

    The voice of the other side leaks into a channel, and a detector of speech hears even a faint echo.
    So when both channels have speech, the clearly quieter one is an echo. Telephone lines differ in
    volume, so each side is measured against its own loudest second.

    People mostly speak in turns. Channels that still have speech at the same time carry the same sound,
    like a mono recording saved as stereo.
    """
    if not all(speech):
        return None
    one, other = (_loudness(channel, found) for channel, found in zip(channels, speech, strict=True))
    for limit in LIMITS_DB:
        sides = [_during(one >= other - limit, speech[0]), _during(other >= one - limit, speech[1])]
        if all(sides) and _in_turns(*sides):
            return sides
    return None


def _in_turns(one: list[Interval], other: list[Interval]) -> bool:
    overlap = sum(max(0.0, min(a[1], b[1]) - max(a[0], b[0])) for a in one for b in other)
    longest = max(sum(end - start for start, end in side) for side in (one, other))
    return overlap <= 0.5 * longest


def _loudness(channel: Samples, speech: list[Interval]) -> NDArray[np.float64]:
    """How loud the speech is in the second around every frame, in dB below the loudest second."""
    size = SAMPLE_RATE // _FRAMES_PER_SEC
    count = len(channel) // size
    energy = np.square(channel[: count * size], dtype=np.float64).reshape(count, size).mean(axis=1)
    spoken = np.zeros(count, dtype=bool)
    for start, end in speech:
        spoken[round(start * _FRAMES_PER_SEC) : round(end * _FRAMES_PER_SEC)] = True
    window = np.ones(_FRAMES_PER_SEC) / _FRAMES_PER_SEC
    second = np.convolve(np.pad(energy * spoken, _FRAMES_PER_SEC // 2), window, mode="valid")
    decibels: NDArray[np.float64] = 10 * np.log10(second / max(second.max(), 1e-12) + 1e-9)
    return decibels


def _during(frames: NDArray[np.bool_], speech: list[Interval]) -> list[Interval]:
    """The parts of the speech that fall on the marked frames."""
    edges = np.flatnonzero(np.diff(frames, prepend=False, append=False)) / _FRAMES_PER_SEC
    runs = [(float(start), float(end)) for start, end in edges.reshape(-1, 2)]
    pieces = [(max(a, c), min(b, d)) for a, b in speech for c, d in runs]
    return [(start, end) for start, end in pieces if end - start > SHORTEST_SEC]
