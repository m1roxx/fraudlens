from dataclasses import dataclass


@dataclass(frozen=True, kw_only=True)
class Event:
    """A fact that has happened in one module and may interest the others.

    Events carry plain values only (strings, numbers, tuples), never the
    entities of the module that publishes them.
    """


class Aggregate:
    """Base class of the entities that record events while they change."""

    def record(self, event: Event) -> None:
        self.__dict__.setdefault("_events", []).append(event)

    def pull_events(self) -> list[Event]:
        events: list[Event] = self.__dict__.pop("_events", [])
        return events
