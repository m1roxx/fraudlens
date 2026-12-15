from fraudlens.modules.identity.domain.ports import TokenService, UserRepository
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.actor import Actor
from fraudlens.shared.domain.errors import Unauthorized


class Authenticate:
    """Token -> actor. The other modules see it as the shared ``Authenticator`` port."""

    def __init__(self, uow: UowFactory, tokens: TokenService) -> None:
        self._uow, self._tokens = uow, tokens

    async def __call__(self, token: str) -> Actor:
        user_id = self._tokens.verify(token)
        async with self._uow() as uow:
            user = await uow.repo(UserRepository).get(user_id)
        if user is None:
            raise Unauthorized("Sign in to continue.")
        # The role is read on every request, so a change of role works at once.
        return user.as_actor()
