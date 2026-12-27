from dataclasses import replace
from pathlib import Path

from fraudlens.modules.calls.application.access import get_open_call
from fraudlens.modules.calls.domain.call import CALL_ROLES, Call
from fraudlens.modules.calls.domain.ports import CallQuery, CallRepository
from fraudlens.shared.application.ports import AudioStorage
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.actor import Actor
from fraudlens.shared.domain.errors import NotFound
from fraudlens.shared.domain.pagination import Page


class ListCalls:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor, query: CallQuery) -> Page[Call]:
        actor.require(*CALL_ROLES)
        if not actor.is_manager:
            query = replace(query, open_to_analyst=actor.id)
        async with self._uow() as uow:
            return await uow.repo(CallRepository).search(query)


class GetCall:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor, call_id: str) -> Call:
        async with self._uow() as uow:
            return await get_open_call(uow.repo(CallRepository), actor, call_id)


class GetCallAudio:
    def __init__(self, uow: UowFactory, storage: AudioStorage) -> None:
        self._uow, self._storage = uow, storage

    async def __call__(self, actor: Actor, call_id: str) -> Path:
        async with self._uow() as uow:
            call = await get_open_call(uow.repo(CallRepository), actor, call_id)
        if call.audio_key is None:
            raise NotFound("This call has no recording.", code="no_recording")
        return self._storage.path(call.audio_key)
