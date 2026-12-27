from fraudlens.modules.calls.domain.call import CALL_ROLES, Call
from fraudlens.modules.calls.domain.ports import CallRepository
from fraudlens.shared.domain.actor import Actor
from fraudlens.shared.domain.errors import NotFound


async def get_open_call(calls: CallRepository, actor: Actor, call_id: str) -> Call:
    """The one way to a single call: every use case that reads or changes one goes through it."""
    actor.require(*CALL_ROLES)
    call = await calls.get(call_id)
    # A call of someone else looks the same as a missing one, so its id tells nothing.
    if call is None or not call.is_open_to(actor):
        raise NotFound("Call not found.")
    return call
