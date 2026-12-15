from fraudlens.modules.experiments.domain.report import ExperimentsReport, ExperimentsSource


class GetExperiments:
    def __init__(self, source: ExperimentsSource) -> None:
        self._source = source

    async def __call__(self) -> ExperimentsReport:
        return await self._source.load()
