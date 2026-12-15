from dataclasses import dataclass

from fraudlens.modules.identity.domain.ports import PasswordHasher, TokenService, UserRepository
from fraudlens.modules.identity.domain.user import User
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.errors import Unauthorized


@dataclass(frozen=True, slots=True)
class Session:
    token: str
    user: User


class Login:
    def __init__(self, uow: UowFactory, hasher: PasswordHasher, tokens: TokenService) -> None:
        self._uow, self._hasher, self._tokens = uow, hasher, tokens

    async def __call__(self, email: str, password: str) -> Session:
        async with self._uow() as uow:
            user = await uow.repo(UserRepository).get_by_email(User.normalize_email(email))
        if user is None or not self._hasher.verify(password, user.password_hash):
            raise Unauthorized("Wrong email or password.", code="invalid_credentials")
        return Session(token=self._tokens.issue(user.id), user=user)
