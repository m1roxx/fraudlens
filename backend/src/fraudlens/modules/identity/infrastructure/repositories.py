from dataclasses import asdict
from typing import Any

from sqlalchemy import insert, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from fraudlens.modules.identity.domain.user import User
from fraudlens.modules.identity.infrastructure.tables import users
from fraudlens.shared.application.uow import Collect
from fraudlens.shared.domain.actor import Role


def _to_user(row: Any) -> User:
    return User(
        id=row.id,
        email=row.email,
        name=row.name,
        organization=row.organization,
        role=Role(row.role),
        password_hash=row.password_hash,
    )


class SqlUserRepository:
    def __init__(self, session: AsyncSession, collect: Collect) -> None:
        self._session = session

    async def get(self, user_id: str) -> User | None:
        row = (await self._session.execute(select(users).where(users.c.id == user_id))).first()
        return _to_user(row) if row else None

    async def get_by_email(self, email: str) -> User | None:
        row = (await self._session.execute(select(users).where(users.c.email == email))).first()
        return _to_user(row) if row else None

    async def list(self) -> list[User]:
        rows = await self._session.execute(select(users).order_by(users.c.name, users.c.id))
        return [_to_user(row) for row in rows]

    async def add(self, user: User) -> None:
        await self._session.execute(insert(users).values(asdict(user)))

    async def update(self, user: User) -> None:
        values = asdict(user)
        await self._session.execute(update(users).where(users.c.id == values.pop("id")).values(values))
