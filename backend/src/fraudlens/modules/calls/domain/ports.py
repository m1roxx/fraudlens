from dataclasses import dataclass
from typing import Protocol

from fraudlens.modules.calls.domain.call import Call, CallLanguage, ReviewStatus
from fraudlens.shared.domain.pagination import Page

UNASSIGNED = "none"


@dataclass(frozen=True, slots=True)
class AnalystWorkload:
    id: str
    name: str
    pending: int
    total: int


@dataclass(frozen=True, slots=True)
class CallQuery:
    status: ReviewStatus | None = None
    language: CallLanguage | None = None
    text: str = ""
    # Only the calls of this analyst; UNASSIGNED: only the calls nobody is assigned to.
    assignee: str | None = None
    # Only the calls this analyst may open: assigned to them or uploaded by them.
    open_to_analyst: str | None = None
    page: int = 1
    page_size: int = 10


class CallRepository(Protocol):
    async def next_id(self) -> str:
        """Reserves the id of a new call, for example ``C-1120``."""
        ...

    async def get(self, call_id: str) -> Call | None: ...
    async def add(self, call: Call) -> None: ...
    async def update(self, call: Call) -> None: ...

    async def search(self, query: CallQuery) -> Page[Call]:
        """Calls that match the query, newest first."""
        ...


class AnalystDirectory(Protocol):
    """The accounts a call can be assigned to: users whose role is analyst now."""

    async def get_name(self, analyst_id: str) -> str | None: ...

    async def workloads(self) -> list[AnalystWorkload]:
        """Every analyst with the number of their calls, by name."""
        ...
