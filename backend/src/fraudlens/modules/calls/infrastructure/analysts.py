from sqlalchemy import case, column, func, select, table
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from fraudlens.modules.calls.domain.call import ReviewStatus
from fraudlens.modules.calls.domain.ports import AnalystWorkload
from fraudlens.modules.calls.infrastructure.tables import calls
from fraudlens.shared.domain.actor import Role

# A read model of the accounts: by column names, without importing the identity module.
users = table("users", column("id"), column("name"), column("role"))


class SqlAnalystDirectory:
    def __init__(self, session_factory: async_sessionmaker[AsyncSession]) -> None:
        self._session_factory = session_factory

    async def get_name(self, analyst_id: str) -> str | None:
        async with self._session_factory() as session:
            name: str | None = await session.scalar(
                select(users.c.name).where(users.c.id == analyst_id, users.c.role == Role.ANALYST.value)
            )
        return name

    async def workloads(self) -> list[AnalystWorkload]:
        pending = func.sum(case((calls.c.review_status == ReviewStatus.PENDING.value, 1), else_=0))
        async with self._session_factory() as session:
            rows = await session.execute(
                select(
                    users.c.id, users.c.name, pending.label("pending"), func.count(calls.c.id).label("total")
                )
                .select_from(users.outerjoin(calls, calls.c.assignee_id == users.c.id))
                .where(users.c.role == Role.ANALYST.value)
                .group_by(users.c.id, users.c.name)
                .order_by(users.c.name, users.c.id)
            )
            return [
                AnalystWorkload(id=row.id, name=row.name, pending=int(row.pending), total=row.total)
                for row in rows
            ]
