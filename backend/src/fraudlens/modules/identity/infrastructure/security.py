from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher as Argon2
from argon2.exceptions import Argon2Error, InvalidHashError

from fraudlens.shared.domain.errors import Unauthorized


class Argon2PasswordHasher:
    def __init__(self) -> None:
        self._argon2 = Argon2()

    def hash(self, password: str) -> str:
        return self._argon2.hash(password)

    def verify(self, password: str, password_hash: str) -> bool:
        try:
            return self._argon2.verify(password_hash, password)
        except (Argon2Error, InvalidHashError):
            return False


class JwtTokenService:
    _ALGORITHM = "HS256"

    def __init__(self, secret_key: str, ttl: timedelta) -> None:
        self._secret_key, self._ttl = secret_key, ttl

    def issue(self, user_id: str) -> str:
        now = datetime.now(UTC)
        claims = {"sub": user_id, "iat": now, "exp": now + self._ttl}
        return jwt.encode(claims, self._secret_key, algorithm=self._ALGORITHM)

    def verify(self, token: str) -> str:
        try:
            claims = jwt.decode(
                token, self._secret_key, algorithms=[self._ALGORITHM], options={"require": ["sub", "exp"]}
            )
        except jwt.PyJWTError:
            raise Unauthorized("The session has expired. Sign in again.") from None
        return str(claims["sub"])
