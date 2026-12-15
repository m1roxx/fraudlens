from dataclasses import dataclass
from typing import Protocol

from fraudlens.modules.calls.domain.call import Call, CallLanguage, ReviewStatus
from fraudlens.shared.domain.pagination import Page


@dataclass(frozen=True, slots=True)
class CallQuery:
    status: ReviewStatus | None = None
    language: CallLanguage | None = None
    text: str = ""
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
