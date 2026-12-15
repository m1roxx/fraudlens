from collections.abc import AsyncIterator
from pathlib import Path
from typing import Protocol

from fraudlens.shared.domain.actor import Actor


class Authenticator(Protocol):
    """Turns a bearer token into the actor. Implemented by the identity module."""

    async def __call__(self, token: str) -> Actor: ...


class AudioStorage(Protocol):
    """Keeps uploaded recordings. A key is opaque and never built from user input."""

    async def save(self, chunks: AsyncIterator[bytes], *, suffix: str, max_bytes: int) -> str:
        """Stores the stream and returns its key; raises PayloadTooLarge above the limit."""
        ...

    def path(self, key: str) -> Path:
        """Local path of a stored recording; raises NotFound if it is missing."""
        ...

    async def delete(self, key: str) -> None: ...
