from datetime import datetime

from fastapi import APIRouter, Response

from fraudlens.modules.notifications.application.inbox import ListNotifications, MarkAllRead
from fraudlens.modules.notifications.domain.notification import NotificationKind
from fraudlens.shared.api.auth import CurrentActor
from fraudlens.shared.api.schemas import ApiModel


class NotificationOut(ApiModel):
    id: str
    kind: NotificationKind
    title: str
    body: str
    created_at: datetime
    read: bool


def build_router(*, list_notifications: ListNotifications, mark_all_read: MarkAllRead) -> APIRouter:
    router = APIRouter(tags=["notifications"])

    @router.get("/notifications", operation_id="listNotifications")
    async def list_notifications_(actor: CurrentActor) -> list[NotificationOut]:
        return [NotificationOut.model_validate(item) for item in await list_notifications(actor)]

    @router.post("/notifications/read-all", operation_id="readAllNotifications", status_code=204)
    async def read_all(actor: CurrentActor) -> Response:
        await mark_all_read(actor)
        return Response(status_code=204)

    return router
