from dataclasses import asdict

from sqlalchemy import insert, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from fraudlens.modules.notifications.domain.notification import Notification, NotificationKind
from fraudlens.modules.notifications.infrastructure.tables import notifications
from fraudlens.shared.application.uow import Collect


class SqlNotificationRepository:
    def __init__(self, session: AsyncSession, collect: Collect) -> None:
        self._session = session

    async def add(self, notification: Notification) -> None:
        values = {**asdict(notification), "kind": notification.kind.value}
        await self._session.execute(insert(notifications).values(values))

    async def list_for_user(self, user_id: str) -> list[Notification]:
        rows = await self._session.execute(
            select(notifications)
            .where(notifications.c.user_id == user_id)
            .order_by(notifications.c.created_at.desc(), notifications.c.id)
        )
        return [Notification(**{**row._asdict(), "kind": NotificationKind(row.kind)}) for row in rows]

    async def mark_all_read(self, user_id: str) -> None:
        await self._session.execute(
            update(notifications)
            .where(notifications.c.user_id == user_id, notifications.c.read.is_(False))
            .values(read=True)
        )
