from arq import create_pool
from arq.connections import ArqRedis, RedisSettings

PROCESS_ANALYSIS = "process_analysis"


class ArqJobQueue:
    """Jobs in Redis, executed by the arq worker (``fraudlens.bootstrap.worker``)."""

    def __init__(self, settings: RedisSettings, pool: ArqRedis | None = None) -> None:
        self._settings = settings
        self._pool = pool
        self._owns_pool = pool is None

    async def enqueue(self, analysis_id: str) -> None:
        if self._pool is None:
            # Connected on first use, so the API starts even while Redis is still coming up.
            self._pool = await create_pool(self._settings)
        # The job id makes a repeated enqueue of the same analysis a no-op.
        await self._pool.enqueue_job(PROCESS_ANALYSIS, analysis_id, _job_id=f"analysis:{analysis_id}")

    async def close(self) -> None:
        if self._pool is not None and self._owns_pool:
            await self._pool.aclose()
            self._pool = None
