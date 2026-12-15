from abc import ABC, abstractmethod
from collections import deque
from collections.abc import Callable, Iterable
from types import TracebackType
from typing import Any, Self

from fraudlens.shared.application.bus import EventBus
from fraudlens.shared.domain.events import Event

MAX_EVENTS_PER_COMMIT = 100


class UnitOfWork(ABC):
    """One business transaction.

    Use cases take their repositories from it by port
    (``uow.repo(CallRepository)``), so the unit of work does not have to know
    the modules. ``commit`` first delivers the events recorded by the saved
    entities to their handlers, then makes everything durable at once.
    """

    def __init__(self, bus: EventBus) -> None:
        self._bus = bus
        self._pending: deque[Event] = deque()
        self._repos: dict[type, Any] = {}

    def repo[T](self, port: type[T]) -> T:
        if port not in self._repos:
            self._repos[port] = self._create_repo(port)
        repo: T = self._repos[port]
        return repo

    def collect(self, events: Iterable[Event]) -> None:
        self._pending.extend(events)

    async def commit(self) -> None:
        delivered = 0
        while self._pending:
            delivered += 1
            if delivered > MAX_EVENTS_PER_COMMIT:
                raise RuntimeError("Event handlers keep publishing events: probably a cycle.")
            await self._bus.dispatch(self._pending.popleft(), self)
        await self._commit()

    async def rollback(self) -> None:
        self._pending.clear()
        await self._rollback()

    async def __aenter__(self) -> Self:
        await self._begin()
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        traceback: TracebackType | None,
    ) -> None:
        # Whatever was not committed explicitly is discarded.
        await self.rollback()
        await self._close()

    @abstractmethod
    def _create_repo(self, port: type) -> Any: ...

    async def _begin(self) -> None:  # noqa: B027
        pass

    @abstractmethod
    async def _commit(self) -> None: ...

    @abstractmethod
    async def _rollback(self) -> None: ...

    async def _close(self) -> None:  # noqa: B027
        pass


type UowFactory = Callable[[], UnitOfWork]
type Collect = Callable[[Iterable[Event]], None]
