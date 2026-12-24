"""Cuts the speech found in a channel into utterances. Times are in seconds."""

from collections.abc import Iterable, Iterator

type Interval = tuple[float, float]

# A longer pause ends the utterance.
PAUSE_SEC = 0.7
# Longer speech is cut at its longest pause, so the risk is also updated during a monologue.
LONGEST_SEC = 15.0


def utterances(speech: Iterable[Interval]) -> list[Interval]:
    """Joins neighbouring intervals of speech of one channel."""
    groups: list[list[Interval]] = []
    for start, end in speech:
        if groups and start - groups[-1][-1][1] <= PAUSE_SEC:
            groups[-1].append((start, end))
        else:
            groups.append([(start, end)])
    return [piece for group in groups for piece in _cut(group)]


def _cut(parts: list[Interval]) -> Iterator[Interval]:
    while parts[-1][1] - parts[0][0] > LONGEST_SEC:
        start = parts[0][0]
        pauses = [k for k in range(1, len(parts)) if parts[k - 1][1] - start <= LONGEST_SEC]
        if pauses:
            k = max(pauses, key=lambda k: parts[k][0] - parts[k - 1][1])
            yield start, parts[k - 1][1]
            parts = parts[k:]
        else:  # speech without a single pause
            yield start, start + LONGEST_SEC
            parts = [(start + LONGEST_SEC, parts[0][1]), *parts[1:]]
    yield parts[0][0], parts[-1][1]
