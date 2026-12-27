"""Reactions of the notifications module to what happens in the other modules."""

from fraudlens.modules.analyses.events import AnalysisFailed
from fraudlens.modules.calls.events import CallAssigned, CallRegistered, CallReviewed
from fraudlens.modules.notifications.domain.notification import (
    Notification,
    NotificationKind,
    NotificationRepository,
)
from fraudlens.shared.application.uow import UnitOfWork
from fraudlens.shared.domain.clock import new_id, utcnow


async def _notify(uow: UnitOfWork, user_id: str, kind: NotificationKind, title: str, body: str) -> None:
    await uow.repo(NotificationRepository).add(
        Notification(id=new_id(), user_id=user_id, kind=kind, title=title, body=body, created_at=utcnow())
    )


async def notify_analysis_finished(event: CallRegistered, uow: UnitOfWork) -> None:
    fraud = event.predicted == "fraud"
    await _notify(
        uow,
        event.uploaded_by,
        NotificationKind.WARNING if fraud else NotificationKind.SUCCESS,
        "Analysis finished",
        f"Call {event.call_id}: {'fraud suspected' if fraud else 'no fraud detected'}, "
        f"risk {event.fused_score:.2f}.",
    )


async def notify_analysis_failed(event: AnalysisFailed, uow: UnitOfWork) -> None:
    await _notify(
        uow,
        event.requested_by,
        NotificationKind.ERROR,
        "Analysis failed",
        f"{event.file_name}: {event.reason}",
    )


async def notify_assignee(event: CallAssigned, uow: UnitOfWork) -> None:
    await _notify(
        uow,
        event.assignee_id,
        NotificationKind.INFO,
        "A call to review",
        f"{event.assigned_by} assigned call {event.call_id} to you.",
    )


async def notify_uploader_of_review(event: CallReviewed, uow: UnitOfWork) -> None:
    if event.uploaded_by is None or event.uploaded_by == event.reviewer_id:
        return
    verdict = "fraud" if event.label == "fraud" else "legitimate"
    await _notify(
        uow,
        event.uploaded_by,
        NotificationKind.INFO,
        "Your call was reviewed",
        f"{event.reviewer_name} marked call {event.call_id} as {verdict}.",
    )
