"""Speech recognition with GigaAM-Multilingual-v2: Russian, Kazakh and both in one sentence.

The model is a folder downloaded from Hugging Face (see the README). It contains Python code that runs
on loading, so it must be the pinned revision from the page of the model.
"""

import os
import sys
from pathlib import Path

# Read by the library when it is imported. Recordings are personal data, so the worker never uses the
# network, not even to look for a newer model.
os.environ.setdefault("HF_HUB_OFFLINE", "1")

import numpy as np
import torch
from transformers import AutoModel

from fraudlens.modules.analyses.infrastructure.speech_text.audio import SAMPLE_RATE, Samples
from fraudlens.modules.analyses.infrastructure.speech_text.utterances import Interval

# A GPU compiles its program anew for every length it has not seen, so an utterance is padded with
# silence to the next of these; the model ignores the padding.
LENGTHS_SEC = (2, 3, 4, 6, 8, 12, 16)


class GigaAM:
    def __init__(self, folder: Path, device: str = "auto") -> None:
        self._device = _available() if device == "auto" else device
        model = AutoModel.from_pretrained(
            str(folder), trust_remote_code=True, local_files_only=True, language="auto"
        ).eval()
        if self._device == "mps":
            # Half precision, as in the file: half the memory, a quarter faster, and the words hardly change.
            encoder = model.model.encoder.half()
            encoder.forward = torch.autocast("mps", dtype=torch.float16)(encoder.forward)
        self._model = model.to(self._device).model
        # The search for the words takes thousands of tiny steps: a processor does them faster than a GPU.
        self._model.heads.to("cpu")
        if sys.platform == "darwin":
            torch.backends.mkldnn.enabled = False  # its LSTM fails on Apple processors
        # The detector of speech is a part of the same model, without a public way to call it alone.
        code = sys.modules[type(model).__module__]
        self._detector = code._load_vad_from_assets(*model._longform_vad_asset_paths, device="cpu")
        self._intervals = code.speech_timestamps
        if self._device != "cpu":
            for seconds in LENGTHS_SEC:
                self.transcribe(np.zeros(seconds * SAMPLE_RATE, dtype=np.float32))

    def speech(self, channel: Samples) -> list[Interval]:
        probabilities = self._detector.speech_probs(torch.from_numpy(channel)).numpy()
        found: list[Interval] = self._intervals(
            probabilities, self._detector.step_sec, len(channel) / SAMPLE_RATE
        )
        return found

    def transcribe(self, utterance: Samples) -> tuple[str, str]:
        size = len(utterance)
        if self._device != "cpu":
            size = next((n * SAMPLE_RATE for n in LENGTHS_SEC if n * SAMPLE_RATE >= size), size)
        audio = torch.zeros(1, size)
        audio[0, : len(utterance)] = torch.from_numpy(utterance)
        length = torch.tensor([len(utterance)])
        with torch.inference_mode():
            encoded, frames = self._model(audio.to(self._device), length.to(self._device), "auto")
            text = self._model.decode(encoded.cpu(), frames.cpu())
        return text["e2e"][0], text["raw"][0]


def _available() -> str:
    if torch.backends.mps.is_available():
        return "mps"
    return "cuda" if torch.cuda.is_available() else "cpu"
