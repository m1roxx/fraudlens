"""The composition root: the only place that knows every module and every adapter.

Adding a module means registering its repositories and event handlers here
and mounting its router in ``app.py``.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import timedelta
from typing import TYPE_CHECKING

from arq.connections import RedisSettings
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from fraudlens.bootstrap import tables as _tables  # noqa: F401 - fills the metadata
from fraudlens.modules.analyses.application.attach_call import attach_call
from fraudlens.modules.analyses.domain.ports import AnalysisRepository, Analyzer, JobQueue
from fraudlens.modules.analyses.events import AnalysisCompleted, AnalysisFailed
from fraudlens.modules.analyses.infrastructure.arq_queue import ArqJobQueue
from fraudlens.modules.analyses.infrastructure.repositories import SqlAnalysisRepository
from fraudlens.modules.analyses.infrastructure.speech_text.analyzer import SpeechTextAnalyzer
from fraudlens.modules.analyses.infrastructure.stub_analyzer import StubAnalyzer
from fraudlens.modules.calls.application.register_analysed_call import register_analysed_call
from fraudlens.modules.calls.domain.ports import CallRepository
from fraudlens.modules.calls.events import CallAssigned, CallRegistered, CallReviewed
from fraudlens.modules.calls.infrastructure.repositories import SqlCallRepository
from fraudlens.modules.identity.domain.ports import PasswordHasher, TokenService, UserRepository
from fraudlens.modules.identity.infrastructure.repositories import SqlUserRepository
from fraudlens.modules.identity.infrastructure.security import Argon2PasswordHasher, JwtTokenService
from fraudlens.modules.notifications.application import handlers as notify
from fraudlens.modules.notifications.domain.notification import NotificationRepository
from fraudlens.modules.notifications.infrastructure.repositories import SqlNotificationRepository
from fraudlens.shared.application.bus import EventBus
from fraudlens.shared.application.ports import AudioStorage
from fraudlens.shared.application.uow import UnitOfWork
from fraudlens.shared.infrastructure.db import create_engine, create_session_factory
from fraudlens.shared.infrastructure.settings import Settings
from fraudlens.shared.infrastructure.storage import LocalAudioStorage
from fraudlens.shared.infrastructure.uow import RepositoryRegistry, SqlAlchemyUnitOfWork

if TYPE_CHECKING:
    from fraudlens.modules.analyses.infrastructure.speech_text.pipeline import Pipeline


def _speech_text(settings: Settings) -> Analyzer:
    def load() -> "Pipeline":
        # Imported by the worker only: the API runs without the packages of the `speech` extra.
        from fraudlens.modules.analyses.infrastructure.speech_text.pipeline import load_pipeline

        return load_pipeline(settings.speech_model, settings.text_model, settings.speech_device)

    return SpeechTextAnalyzer(load)


# The analysers that FRAUDLENS_ANALYZER can select. The next models of the thesis are added here.
ANALYZERS: dict[str, Callable[[Settings], Analyzer]] = {
    "stub": lambda _: StubAnalyzer(),
    "text": _speech_text,
}


def build_event_bus() -> EventBus:
    """Who reacts to what. The publishing module knows none of its subscribers."""
    bus = EventBus()
    bus.subscribe(AnalysisCompleted, register_analysed_call)
    bus.subscribe(CallRegistered, attach_call)
    bus.subscribe(CallRegistered, notify.notify_analysis_finished)
    bus.subscribe(AnalysisFailed, notify.notify_analysis_failed)
    bus.subscribe(CallAssigned, notify.notify_assignee)
    bus.subscribe(CallReviewed, notify.notify_uploader_of_review)
    return bus


def build_repository_registry() -> RepositoryRegistry:
    registry = RepositoryRegistry()
    registry.register(UserRepository, SqlUserRepository)
    registry.register(CallRepository, SqlCallRepository)
    registry.register(AnalysisRepository, SqlAnalysisRepository)
    registry.register(NotificationRepository, SqlNotificationRepository)
    return registry


@dataclass
class Container:
    settings: Settings
    engine: AsyncEngine
    session_factory: async_sessionmaker[AsyncSession]
    bus: EventBus
    registry: RepositoryRegistry
    storage: AudioStorage
    hasher: PasswordHasher
    tokens: TokenService
    analyzer: Analyzer
    queue: JobQueue

    def uow(self) -> UnitOfWork:
        return SqlAlchemyUnitOfWork(self.session_factory, self.registry, self.bus)

    async def close(self) -> None:
        if isinstance(self.queue, ArqJobQueue):
            await self.queue.close()
        await self.engine.dispose()


def build_container(settings: Settings | None = None, *, queue: JobQueue | None = None) -> Container:
    settings = settings or Settings()
    if settings.analyzer not in ANALYZERS:
        raise ValueError(f"Unknown analyzer {settings.analyzer!r}; available: {', '.join(ANALYZERS)}.")
    engine = create_engine(settings.database_url)
    return Container(
        settings=settings,
        engine=engine,
        session_factory=create_session_factory(engine),
        bus=build_event_bus(),
        registry=build_repository_registry(),
        storage=LocalAudioStorage(settings.storage_dir),
        hasher=Argon2PasswordHasher(),
        tokens=JwtTokenService(settings.secret_key, timedelta(minutes=settings.token_ttl_minutes)),
        analyzer=ANALYZERS[settings.analyzer](settings),
        queue=queue or ArqJobQueue(RedisSettings.from_dsn(settings.redis_url)),
    )
