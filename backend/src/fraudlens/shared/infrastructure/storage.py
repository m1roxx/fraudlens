import asyncio
from collections.abc import AsyncIterator
from pathlib import Path
from uuid import uuid4

from fraudlens.shared.domain.errors import NotFound, PayloadTooLarge


class LocalAudioStorage:
    """Recordings as files in one directory. The key is a random file name."""

    def __init__(self, root: Path) -> None:
        self._root = root

    async def save(self, chunks: AsyncIterator[bytes], *, suffix: str, max_bytes: int) -> str:
        self._root.mkdir(parents=True, exist_ok=True)
        key = f"{uuid4().hex}{suffix}"
        target = self._root / key
        size = 0
        try:
            with target.open("wb") as file:
                async for chunk in chunks:
                    size += len(chunk)
                    if size > max_bytes:
                        raise PayloadTooLarge(f"The file is larger than {max_bytes // (1024 * 1024)} MB.")
                    await asyncio.to_thread(file.write, chunk)
        except BaseException:
            target.unlink(missing_ok=True)
            raise
        return key

    def path(self, key: str) -> Path:
        # A key is a bare file name; anything else never came from `save`.
        target = self._root / key
        if Path(key).name != key or not target.is_file():
            raise NotFound("The recording is not available.")
        return target

    async def delete(self, key: str) -> None:
        if Path(key).name == key:
            (self._root / key).unlink(missing_ok=True)
