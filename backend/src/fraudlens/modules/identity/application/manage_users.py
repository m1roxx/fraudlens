from fraudlens.modules.identity.domain.ports import UserRepository
from fraudlens.modules.identity.domain.user import User
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.actor import Actor, Role
from fraudlens.shared.domain.errors import NotFound


class ListUsers:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor) -> list[User]:
        actor.require_admin()
        async with self._uow() as uow:
            return await uow.repo(UserRepository).list()


class ChangeUserRole:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor, user_id: str, role: Role) -> User:
        actor.require_admin()
        async with self._uow() as uow:
            users = uow.repo(UserRepository)
            user = await users.get(user_id)
            if user is None:
                raise NotFound("No such user.")
            user.change_role(role, by=actor)
            await users.update(user)
            await uow.commit()
        return user
