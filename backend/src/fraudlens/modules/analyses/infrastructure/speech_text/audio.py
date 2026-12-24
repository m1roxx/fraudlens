"""A recording of any accepted format as 16 kHz samples, one array per channel. Needs ffmpeg."""

import shutil
import subprocess
from pathlib import Path

import numpy as np
from numpy.typing import NDArray

from fraudlens.shared.domain.errors import Invalid

type Samples = NDArray[np.float32]

SAMPLE_RATE = 16_000
MAX_MINUTES = 30
TOOLS = ("ffmpeg", "ffprobe")
# Half an hour of audio is decoded in seconds; a broken file must not hold the worker.
DECODING_LIMIT_SEC = 60

# The file comes from a user and its name says nothing about its content. ffmpeg may open only the
# accepted formats and only this one file: a playlist named *.wav could point to other files of the server.
_ONLY_THIS_FILE = (
    *("-v", "error"),
    *("-protocol_whitelist", "file"),
    *("-format_whitelist", "wav,mp3,ogg,flac,mov,matroska"),
)


def read_channels(recording: Path) -> list[Samples]:
    """Both channels of a stereo recording; more than two are mixed into one."""
    probe = ("-select_streams", "a:0", "-show_entries", "stream=channels", "-of", "csv=p=0")
    count = _run("ffprobe", *_ONLY_THIS_FILE, *probe, str(recording)).decode().strip(" ,\n")
    channels = 2 if count == "2" else 1
    output = (
        *("-map", "0:a:0"),
        *("-ac", str(channels)),
        *("-ar", str(SAMPLE_RATE)),
        # The length in the header may be missing or wrong, so the decoder itself is stopped.
        *("-t", str(MAX_MINUTES * 60 + 1)),
        *("-f", "f32le", "-"),
    )
    decoded = _run("ffmpeg", "-nostdin", *_ONLY_THIS_FILE, "-i", str(recording), *output)
    samples = np.frombuffer(decoded, dtype=np.float32).reshape(-1, channels).T.copy()
    if samples.shape[1] > MAX_MINUTES * 60 * SAMPLE_RATE:
        raise Invalid(f"The recording is longer than {MAX_MINUTES} minutes.")
    return list(samples)


def mixed(channels: list[Samples]) -> Samples:
    return np.mean(channels, axis=0, dtype=np.float32)


def _run(tool: str, *arguments: str) -> bytes:
    command = [shutil.which(tool) or tool, *arguments]
    done = subprocess.run(  # noqa: S603 - no shell, own arguments
        command, capture_output=True, check=False, timeout=DECODING_LIMIT_SEC
    )
    if done.returncode != 0 or not done.stdout:
        raise Invalid("The file is not a readable audio recording.")
    return done.stdout
