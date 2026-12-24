import asyncio
import logging

from fraudlens.modules.analyses.domain.ports import AnalysisRepository, Analyzer, JobQueue
from fraudlens.shared.application.ports import AudioStorage
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.clock import utcnow
from fraudlens.shared.domain.errors import DomainError

logger = logging.getLogger(__name__)

# An analysis that takes longer fails. Without the limit the queue would cancel the job, leave it
# `processing`, and the worker would take it again every minute.
TIME_LIMIT_SEC = 15 * 60


class ProcessAnalysis:
    """Runs in the worker: analyses the recording and publishes the outcome.

    Completing the job publishes ``AnalysisCompleted``; the calls module turns
    it into a call and the notifications module tells the user, all in the
    transaction that marks the job as done.
    """

    def __init__(
        self,
        uow: UowFactory,
        storage: AudioStorage,
        analyzer: Analyzer,
        *,
        time_limit_sec: float = TIME_LIMIT_SEC,
    ) -> None:
        self._uow, self._storage, self._analyzer = uow, storage, analyzer
        self._time_limit_sec = time_limit_sec

    async def __call__(self, analysis_id: str) -> None:
        async with self._uow() as uow:
            analyses = uow.repo(AnalysisRepository)
            analysis = await analyses.get(analysis_id)
            if analysis is None or analysis.is_finished:
                return  # deleted, or delivered twice by the queue
            analysis.start(self._analyzer.name)
            await analyses.update(analysis)
            await uow.commit()

        try:
            async with asyncio.timeout(self._time_limit_sec):
                result = await self._analyzer.analyze(
                    self._storage.path(analysis.audio_key), language_hint=analysis.language_hint
                )
            async with self._uow() as uow:
                analysis.complete(result, now=utcnow())
                await uow.repo(AnalysisRepository).update(analysis)
                await uow.commit()
        except Exception as error:
            logger.exception("Analysis %s failed", analysis_id)
            if isinstance(error, DomainError):
                reason = error.detail
            elif isinstance(error, TimeoutError):
                reason = "The analysis took too long."
            else:
                reason = "The recording could not be analysed."
            async with self._uow() as uow:
                analyses = uow.repo(AnalysisRepository)
                # Read again: the failed transaction left the object above half-changed.
                failed = await analyses.get(analysis_id)
                if failed is not None and not failed.is_finished:
                    failed.fail(reason, now=utcnow())
                    await analyses.update(failed)
                    await uow.commit()


class RequeueUnfinished:
    """Puts every unfinished job back on the queue: after a restart or a lost message."""

    def __init__(self, uow: UowFactory, queue: JobQueue) -> None:
        self._uow, self._queue = uow, queue

    async def __call__(self) -> int:
        async with self._uow() as uow:
            unfinished = await uow.repo(AnalysisRepository).list_unfinished()
        for analysis in unfinished:
            await self._queue.enqueue(analysis.id)
        return len(unfinished)
