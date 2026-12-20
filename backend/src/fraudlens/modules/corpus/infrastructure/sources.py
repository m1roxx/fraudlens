import asyncio
from pathlib import Path


class EmptyCorpus:
    """No corpus is configured: the page shows its empty state."""

    async def load(self) -> bytes:
        return b'{"model":"none","dialogues":[]}'


class JsonFileCorpus:
    """The file written by the export script of the corpus. It is read once and kept as bytes."""

    def __init__(self, path: Path) -> None:
        self._path = path
        self._body: bytes | None = None

    async def load(self) -> bytes:
        if self._body is None:
            self._body = await asyncio.to_thread(self._path.read_bytes)
        return self._body
