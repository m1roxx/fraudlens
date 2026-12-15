from fraudlens.modules.analyses.domain.analysis import Analysis
from fraudlens.modules.analyses.domain.ports import AnalysisRepository
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.actor import Actor
from fraudlens.shared.domain.errors import NotFound


class ListAnalyses:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor) -> list[Analysis]:
        async with self._uow() as uow:
            return await uow.repo(AnalysisRepository).list_for_user(actor.id)


class GetAnalysis:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor, analysis_id: str) -> Analysis:
        async with self._uow() as uow:
            analysis = await uow.repo(AnalysisRepository).get(analysis_id)
        # Someone else's job looks the same as a missing one.
        if analysis is None or (analysis.requested_by != actor.id and not actor.is_admin):
            raise NotFound("Analysis not found.")
        return analysis
