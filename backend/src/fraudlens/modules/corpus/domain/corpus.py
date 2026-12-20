from typing import Protocol


class CorpusSource(Protocol):
    async def load(self) -> bytes:
        """The exported corpus: a JSON document in the shape of the `Corpus` schema of the contract."""
        ...
