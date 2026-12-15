from fraudlens.modules.analyses.domain.ports import AnalysisRepository
from fraudlens.modules.calls.events import CallRegistered
from fraudlens.shared.application.uow import UnitOfWork


async def attach_call(event: CallRegistered, uow: UnitOfWork) -> None:
    """Reaction to the registered call: the job remembers which call it produced."""
    analyses = uow.repo(AnalysisRepository)
    analysis = await analyses.get(event.analysis_id)
    if analysis is not None:
        analysis.attach_call(event.call_id)
        await analyses.update(analysis)
