from fraudlens.modules.calls.application.access import get_open_call
from fraudlens.modules.calls.domain.call import Call, Verdict
from fraudlens.modules.calls.domain.ports import CallRepository
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.actor import Actor


class ReviewCall:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor, call_id: str, label: Verdict) -> Call:
        async with self._uow() as uow:
            calls = uow.repo(CallRepository)
            call = await get_open_call(calls, actor, call_id)
            call.review(label, by=actor)
            await calls.update(call)
            await uow.commit()
        return call
