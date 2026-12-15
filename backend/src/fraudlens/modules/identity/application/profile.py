from fraudlens.modules.identity.domain.ports import UserRepository
from fraudlens.modules.identity.domain.user import User
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.actor import Actor
from fraudlens.shared.domain.errors import Unauthorized


class GetProfile:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor) -> User:
        async with self._uow() as uow:
            user = await uow.repo(UserRepository).get(actor.id)
        if user is None:
            raise Unauthorized("Sign in to continue.")
        return user


class UpdateProfile:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor, *, name: str | None, organization: str | None) -> User:
        async with self._uow() as uow:
            users = uow.repo(UserRepository)
            user = await users.get(actor.id)
            if user is None:
                raise Unauthorized("Sign in to continue.")
            user.update_profile(name=name, organization=organization)
            await users.update(user)
            await uow.commit()
        return user
