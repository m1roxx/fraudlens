"""The worker process: ``arq fraudlens.bootstrap.worker.WorkerSettings``."""

import logging
from typing import Any, ClassVar

from arq import cron, func
from arq.connections import RedisSettings

from fraudlens.bootstrap.container import Container, build_container
from fraudlens.modules.analyses.application.process_analysis import ProcessAnalysis, RequeueUnfinished
from fraudlens.modules.analyses.infrastructure.arq_queue import PROCESS_ANALYSIS, ArqJobQueue
from fraudlens.shared.infrastructure.settings import Settings

logger = logging.getLogger(__name__)
settings = Settings()


async def process_analysis(ctx: dict[str, Any], analysis_id: str) -> None:
    c: Container = ctx["container"]
    await ProcessAnalysis(c.uow, c.storage, c.analyzer)(analysis_id)


async def requeue_unfinished(ctx: dict[str, Any]) -> None:
    """Jobs lost by a crash or by Redis being down at upload time get back on the queue."""
    c: Container = ctx["container"]
    count = await RequeueUnfinished(c.uow, c.queue)()
    if count:
        logger.info("Re-queued %d unfinished analyses", count)


async def startup(ctx: dict[str, Any]) -> None:
    redis_settings = RedisSettings.from_dsn(settings.redis_url)
    ctx["container"] = build_container(settings, queue=ArqJobQueue(redis_settings, pool=ctx["redis"]))
    await requeue_unfinished(ctx)


async def shutdown(ctx: dict[str, Any]) -> None:
    await ctx["container"].close()


class WorkerSettings:
    redis_settings = RedisSettings.from_dsn(settings.redis_url)
    # No stored result: the outcome lives in the database, and a kept result
    # would block re-queueing the same analysis.
    functions: ClassVar = [func(process_analysis, name=PROCESS_ANALYSIS, keep_result=0, max_tries=1)]
    cron_jobs: ClassVar = [cron(requeue_unfinished, second=0)]
    on_startup = startup
    on_shutdown = shutdown
    job_timeout = 15 * 60
    max_jobs = 2
