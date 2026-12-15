from pathlib import Path

from fraudlens.modules.calls.domain.call import Call
from fraudlens.modules.calls.domain.ports import CallQuery, CallRepository
from fraudlens.shared.application.ports import AudioStorage
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.errors import NotFound
from fraudlens.shared.domain.pagination import Page


class ListCalls:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, query: CallQuery) -> Page[Call]:
        async with self._uow() as uow:
            return await uow.repo(CallRepository).search(query)


class GetCall:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, call_id: str) -> Call:
        async with self._uow() as uow:
            call = await uow.repo(CallRepository).get(call_id)
        if call is None:
            raise NotFound("Call not found.")
        return call


class GetCallAudio:
    def __init__(self, uow: UowFactory, storage: AudioStorage) -> None:
        self._uow, self._storage = uow, storage

    async def __call__(self, call_id: str) -> Path:
        async with self._uow() as uow:
            call = await uow.repo(CallRepository).get(call_id)
        if call is None:
            raise NotFound("Call not found.")
        if call.audio_key is None:
            raise NotFound("This call has no recording.", code="no_recording")
        return self._storage.path(call.audio_key)
