import logging
from collections.abc import AsyncIterator

from fraudlens.modules.analyses.domain.analysis import LANGUAGE_HINTS, Analysis, audio_suffix
from fraudlens.modules.analyses.domain.ports import AnalysisRepository, JobQueue
from fraudlens.shared.application.ports import AudioStorage
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.actor import Actor, Role
from fraudlens.shared.domain.clock import new_id, utcnow
from fraudlens.shared.domain.errors import Invalid

logger = logging.getLogger(__name__)


class SubmitAnalysis:
    """Accepts a recording, stores it and queues its analysis."""

    def __init__(
        self, uow: UowFactory, storage: AudioStorage, queue: JobQueue, *, analyzer_name: str, max_bytes: int
    ) -> None:
        self._uow, self._storage, self._queue = uow, storage, queue
        self._analyzer_name, self._max_bytes = analyzer_name, max_bytes

    async def __call__(
        self, actor: Actor, *, file_name: str, chunks: AsyncIterator[bytes], language_hint: str | None
    ) -> Analysis:
        actor.require(Role.ANALYST, Role.MANAGER)
        suffix = audio_suffix(file_name)
        if language_hint is not None and language_hint not in LANGUAGE_HINTS:
            raise Invalid("The language must be one of: ru, kk, mixed.")

        audio_key = await self._storage.save(chunks, suffix=suffix, max_bytes=self._max_bytes)
        analysis = Analysis(
            id=new_id(),
            file_name=file_name[:255],
            audio_key=audio_key,
            requested_by=actor.id,
            analyzer=self._analyzer_name,
            created_at=utcnow(),
            language_hint=language_hint,
        )
        try:
            async with self._uow() as uow:
                await uow.repo(AnalysisRepository).add(analysis)
                await uow.commit()
        except BaseException:
            await self._storage.delete(audio_key)
            raise

        # Queued only after the commit, so the worker always finds the job.
        try:
            await self._queue.enqueue(analysis.id)
        except Exception:
            # The job stays `queued`; the worker picks it up on its next sweep.
            logger.exception("Could not enqueue analysis %s", analysis.id)
        return analysis
