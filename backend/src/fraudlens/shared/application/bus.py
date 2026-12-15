from collections import defaultdict
from collections.abc import Awaitable, Callable
from typing import TYPE_CHECKING, Any

from fraudlens.shared.domain.events import Event

if TYPE_CHECKING:
    from fraudlens.shared.application.uow import UnitOfWork

type Handler[E: Event] = Callable[[E, "UnitOfWork"], Awaitable[None]]


class EventBus:
    """In-process publish/subscribe between modules.

    A module publishes an event without knowing who listens. Handlers run
    inside the unit of work that produced the event, so the reaction is saved
    in the same transaction or not at all.
    """

    def __init__(self) -> None:
        self._handlers: defaultdict[type[Event], list[Handler[Any]]] = defaultdict(list)

    def subscribe[E: Event](self, event_type: type[E], handler: Handler[E]) -> None:
        self._handlers[event_type].append(handler)

    async def dispatch(self, event: Event, uow: "UnitOfWork") -> None:
        for handler in self._handlers[type(event)]:
            await handler(event, uow)
