"""Fraud risk of a growing transcript: TF-IDF with logistic regression, without scikit-learn.

The model is a JSON file. It is trained outside this repository, and its path comes from the settings:

    format      "fraudlens-text-risk/1"
    words       n-gram of 1-2 words -> [idf, coefficient]
    characters  n-gram of 2-5 characters of a word -> [idf, coefficient]
    intercept   of the logistic regression
    threshold   the score from which a call is an alert
    checks      [text, score] pairs calculated by scikit-learn

The features are those of ``TfidfVectorizer(sublinear_tf=True)`` with the analysers ``word`` and
``char_wb``: each of the two blocks is normalised to unit length on its own.
"""

import json
import math
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Self

FORMAT = "fraudlens-text-risk/1"

type Weights = dict[str, tuple[float, float]]

_WORD = re.compile(r"\b\w\w+\b")  # the token pattern of scikit-learn


def plain(text: str) -> str:
    """The form of the text the model was trained on: lower case, no punctuation."""
    return " ".join(re.sub(r"[^\w\s]|_", " ", text.lower().replace("ё", "е")).split())


@dataclass(frozen=True, slots=True)
class TextRiskModel:
    words: Weights
    characters: Weights
    intercept: float
    threshold: float

    @classmethod
    def load(cls, path: Path) -> Self:
        """Reads the file and makes sure that the scores here are the same as where it was trained."""
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except ValueError:  # another file
            data = None
        if not isinstance(data, dict) or data.get("format") != FORMAT:
            raise ValueError(f"{path} is not a text model of the format {FORMAT}.")
        model = cls(
            words={gram: (idf, coefficient) for gram, (idf, coefficient) in data["words"].items()},
            characters={gram: (idf, coefficient) for gram, (idf, coefficient) in data["characters"].items()},
            intercept=data["intercept"],
            threshold=data["threshold"],
        )
        for text, expected in data["checks"]:
            call = CallRisk(model)
            call.add(text)
            if abs(call.score - expected) > 0.001:
                raise ValueError(f"{path}: the score of {text!r} is {call.score:.4f}, not {expected:.4f}.")
        return model


class CallRisk:
    """The risk of one call. A new utterance changes only its own n-grams, so a long call is not slower."""

    def __init__(self, model: TextRiskModel) -> None:
        self._model = model
        self._words, self._characters = _Block(model.words), _Block(model.characters)
        self._last_word: str | None = None

    @property
    def score(self) -> float:
        """The decision function of the classifier for everything said so far."""
        return self._model.intercept + self._words.score + self._characters.score

    def add(self, utterance: str) -> float:
        """Adds an utterance and returns the risk of the call up to and including it.

        The risk is in [0, 1] and is 0.5 at the alert threshold. It is not a calibrated probability.
        """
        text = plain(utterance)
        for word in _WORD.findall(text):
            self._words.add(word)
            if self._last_word is not None:
                self._words.add(f"{self._last_word} {word}")
            self._last_word = word
        for word in text.split():
            padded = f" {word} "
            for size in range(2, 6):
                # A word shorter than the n-gram is counted once, as a whole.
                for start in range(max(1, len(padded) - size + 1)):
                    self._characters.add(padded[start : start + size])
                if len(padded) <= size:
                    break
        return 1 / (1 + math.exp(self._model.threshold - self.score))


class _Block:
    """Sum of the weighted features of one kind, divided by the length of their vector."""

    def __init__(self, weights: Weights) -> None:
        self._weights = weights
        self._counts: dict[str, int] = {}
        self._dot = self._square = 0.0

    @property
    def score(self) -> float:
        return self._dot / math.sqrt(self._square) if self._square > 0 else 0.0

    def add(self, gram: str) -> None:
        if (weight := self._weights.get(gram)) is None:
            return
        idf, coefficient = weight
        count = self._counts.get(gram, 0)
        self._counts[gram] = count + 1
        old = (1 + math.log(count)) * idf if count else 0.0
        new = (1 + math.log(count + 1)) * idf
        self._dot += (new - old) * coefficient
        self._square += new * new - old * old
