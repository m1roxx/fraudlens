from fraudlens.modules.notifications.domain.notification import Notification, NotificationRepository
from fraudlens.shared.application.uow import UowFactory
from fraudlens.shared.domain.actor import Actor


class ListNotifications:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor) -> list[Notification]:
        async with self._uow() as uow:
            return await uow.repo(NotificationRepository).list_for_user(actor.id)


class MarkAllRead:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def __call__(self, actor: Actor) -> None:
        async with self._uow() as uow:
            await uow.repo(NotificationRepository).mark_all_read(actor.id)
            await uow.commit()
