from collections.abc import Callable
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from fraudlens.shared.application.bus import EventBus
from fraudlens.shared.application.uow import Collect, UnitOfWork

type RepoFactory = Callable[[AsyncSession, Collect], Any]


class RepositoryRegistry:
    """Which SQL repository implements which port. Each module registers its own."""

    def __init__(self) -> None:
        self._factories: dict[type, RepoFactory] = {}

    def register(self, port: type, factory: RepoFactory) -> None:
        self._factories[port] = factory

    def create(self, port: type, session: AsyncSession, collect: Collect) -> Any:
        try:
            factory = self._factories[port]
        except KeyError:
            raise LookupError(f"No repository is registered for {port.__name__}.") from None
        return factory(session, collect)


class SqlAlchemyUnitOfWork(UnitOfWork):
    def __init__(
        self,
        session_factory: async_sessionmaker[AsyncSession],
        registry: RepositoryRegistry,
        bus: EventBus,
    ) -> None:
        super().__init__(bus)
        self._session_factory = session_factory
        self._registry = registry
        self._session: AsyncSession | None = None

    @property
    def session(self) -> AsyncSession:
        if self._session is None:
            raise RuntimeError("The unit of work is used outside of `async with`.")
        return self._session

    def _create_repo(self, port: type) -> Any:
        return self._registry.create(port, self.session, self.collect)

    async def _begin(self) -> None:
        self._session = self._session_factory()

    async def _commit(self) -> None:
        await self.session.commit()

    async def _rollback(self) -> None:
        if self._session is not None:
            await self._session.rollback()

    async def _close(self) -> None:
        if self._session is not None:
            await self._session.close()
            self._session = None
        self._repos.clear()
