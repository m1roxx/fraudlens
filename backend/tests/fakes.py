"""In-memory adapters: the use cases run on them without PostgreSQL, Redis or files."""

import asyncio
from collections.abc import AsyncIterator
from copy import deepcopy
from pathlib import Path
from typing import Any

from fraudlens.bootstrap.container import build_event_bus
from fraudlens.modules.analyses.domain.analysis import Analysis, AnalysisResult
from fraudlens.modules.analyses.domain.ports import AnalysisRepository
from fraudlens.modules.calls.domain.call import Call
from fraudlens.modules.calls.domain.ports import AnalystWorkload, CallQuery, CallRepository
from fraudlens.modules.identity.domain.ports import UserRepository
from fraudlens.modules.identity.domain.user import User
from fraudlens.modules.notifications.domain.notification import Notification, NotificationRepository
from fraudlens.shared.application.bus import EventBus
from fraudlens.shared.application.uow import Collect, UnitOfWork
from fraudlens.shared.domain.pagination import Page


class Store:
    """The committed state shared by every unit of work of one test."""

    def __init__(self) -> None:
        self.users: dict[str, User] = {}
        self.calls: dict[str, Call] = {}
        self.analyses: dict[str, Analysis] = {}
        self.notifications: list[Notification] = []
        self.next_call_number = 1000


class _Repo:
    def __init__(self, store: Store, collect: Collect) -> None:
        self._store, self._collect = store, collect


class InMemoryUsers(_Repo):
    async def get(self, user_id: str) -> User | None:
        return deepcopy(self._store.users.get(user_id))

    async def get_by_email(self, email: str) -> User | None:
        return deepcopy(next((u for u in self._store.users.values() if u.email == email), None))

    async def list(self) -> list[User]:
        return deepcopy(list(self._store.users.values()))

    async def add(self, user: User) -> None:
        self._store.users[user.id] = deepcopy(user)

    update = add


class InMemoryCalls(_Repo):
    async def next_id(self) -> str:
        self._store.next_call_number += 1
        return f"C-{self._store.next_call_number - 1}"

    async def get(self, call_id: str) -> Call | None:
        return deepcopy(self._store.calls.get(call_id))

    async def add(self, call: Call) -> None:
        self._collect(call.pull_events())
        self._store.calls[call.id] = deepcopy(call)

    update = add

    async def search(self, query: CallQuery) -> Page[Call]:
        found = [
            call
            for call in self._store.calls.values()
            if query.open_to_analyst is None
            or call.uploaded_by == query.open_to_analyst
            or (call.assignee is not None and call.assignee.id == query.open_to_analyst)
        ]
        items = sorted(found, key=lambda call: call.started_at, reverse=True)
        return Page(items=deepcopy(items), total=len(items), page=1, page_size=len(items) or 1)


class InMemoryAnalyses(_Repo):
    async def get(self, analysis_id: str) -> Analysis | None:
        return deepcopy(self._store.analyses.get(analysis_id))

    async def add(self, analysis: Analysis) -> None:
        self._collect(analysis.pull_events())
        self._store.analyses[analysis.id] = deepcopy(analysis)

    update = add

    async def list_for_user(self, user_id: str) -> list[Analysis]:
        return deepcopy([a for a in self._store.analyses.values() if a.requested_by == user_id])

    async def list_unfinished(self) -> list[Analysis]:
        return deepcopy([a for a in self._store.analyses.values() if not a.is_finished])


class InMemoryNotifications(_Repo):
    async def add(self, notification: Notification) -> None:
        self._store.notifications.append(deepcopy(notification))

    async def list_for_user(self, user_id: str) -> list[Notification]:
        return deepcopy([n for n in self._store.notifications if n.user_id == user_id])

    async def mark_all_read(self, user_id: str) -> None:
        for notification in self._store.notifications:
            if notification.user_id == user_id:
                notification.read = True


REPOSITORIES: dict[type, type[_Repo]] = {
    UserRepository: InMemoryUsers,
    CallRepository: InMemoryCalls,
    AnalysisRepository: InMemoryAnalyses,
    NotificationRepository: InMemoryNotifications,
}


class InMemoryUnitOfWork(UnitOfWork):
    """Works on a copy of the store and swaps it in on commit, so a rollback loses everything."""

    def __init__(self, store: Store, bus: EventBus) -> None:
        super().__init__(bus)
        self._committed = store
        self._working = deepcopy(store)

    def _create_repo(self, port: type) -> Any:
        return REPOSITORIES[port](self._working, self.collect)

    async def _commit(self) -> None:
        self._committed.__dict__.update(deepcopy(self._working.__dict__))

    async def _rollback(self) -> None:
        self._working = deepcopy(self._committed)
        self._repos.clear()


class Fakes:
    """One in-memory world: the real event bus wiring on fake storage."""

    def __init__(self) -> None:
        self.store = Store()
        self.bus = build_event_bus()
        self.queue = FakeQueue()
        self.storage = FakeStorage()

    def uow(self) -> InMemoryUnitOfWork:
        return InMemoryUnitOfWork(self.store, self.bus)


class FakeQueue:
    def __init__(self) -> None:
        self.enqueued: list[str] = []

    async def enqueue(self, analysis_id: str) -> None:
        self.enqueued.append(analysis_id)


class FakeStorage:
    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}

    async def save(self, chunks: AsyncIterator[bytes], *, suffix: str, max_bytes: int) -> str:
        key = f"file-{len(self.files) + 1}{suffix}"
        self.files[key] = b"".join([chunk async for chunk in chunks])
        return key

    def path(self, key: str) -> Path:
        return Path(key)

    async def delete(self, key: str) -> None:
        self.files.pop(key, None)


class FakeAnalysts:
    def __init__(self, **names: str) -> None:
        self._names = names

    async def get_name(self, analyst_id: str) -> str | None:
        return self._names.get(analyst_id)

    async def workloads(self) -> list[AnalystWorkload]:
        return [AnalystWorkload(id=key, name=name, pending=0, total=0) for key, name in self._names.items()]


class FakeAnalyzer:
    def __init__(
        self, result: AnalysisResult | Exception, *, name: str = "fake", takes_sec: float = 0
    ) -> None:
        self.name = name
        self._result, self._takes_sec = result, takes_sec

    async def load(self) -> None:
        pass

    async def analyze(self, audio: Path, *, language_hint: str | None) -> AnalysisResult:
        await asyncio.sleep(self._takes_sec)
        if isinstance(self._result, Exception):
            raise self._result
        return self._result
