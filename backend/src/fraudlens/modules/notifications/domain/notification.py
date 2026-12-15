from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Protocol


class NotificationKind(StrEnum):
    INFO = "info"
    SUCCESS = "success"
    WARNING = "warning"
    ERROR = "error"


@dataclass(slots=True)
class Notification:
    id: str
    user_id: str
    kind: NotificationKind
    title: str
    body: str
    created_at: datetime
    read: bool = False


class NotificationRepository(Protocol):
    async def add(self, notification: Notification) -> None: ...

    async def list_for_user(self, user_id: str) -> list[Notification]:
        """The user's notifications, newest first."""
        ...

    async def mark_all_read(self, user_id: str) -> None: ...
