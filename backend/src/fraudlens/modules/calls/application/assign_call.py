from fraudlens.modules.calls.application.access import get_open_call
from fraudlens.modules.calls.domain.call import Assignee, Call
from fraudlens.modules.calls.domain.ports import AnalystDirectory, AnalystWorkload, CallRepository
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.actor import Actor, Role
from fraudlens.shared.domain.errors import Invalid


class ListAnalysts:
    def __init__(self, analysts: AnalystDirectory) -> None:
        self._analysts = analysts

    async def __call__(self, actor: Actor) -> list[AnalystWorkload]:
        actor.require(Role.MANAGER)
        return await self._analysts.workloads()


class AssignCall:
    def __init__(self, uow: UowFactory, analysts: AnalystDirectory) -> None:
        self._uow, self._analysts = uow, analysts

    async def __call__(self, actor: Actor, call_id: str, assignee_id: str | None) -> Call:
        actor.require(Role.MANAGER)
        async with self._uow() as uow:
            calls = uow.repo(CallRepository)
            call = await get_open_call(calls, actor, call_id)
            call.assign(await self._find(assignee_id), by=actor)
            await calls.update(call)
            await uow.commit()
        return call

    async def _find(self, analyst_id: str | None) -> Assignee | None:
        if analyst_id is None:
            return None
        name = await self._analysts.get_name(analyst_id)
        if name is None:
            raise Invalid("A call can be assigned to an analyst only.", code="not_an_analyst")
        return Assignee(id=analyst_id, name=name)
