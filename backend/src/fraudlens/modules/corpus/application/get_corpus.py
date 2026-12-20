from fraudlens.modules.corpus.domain.corpus import CorpusSource


class GetCorpus:
    def __init__(self, source: CorpusSource) -> None:
        self._source = source

    async def __call__(self) -> bytes:
        return await self._source.load()
