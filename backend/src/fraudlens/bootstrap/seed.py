"""Fills an empty database with the demo accounts and the synthetic corpus.

    python -m fraudlens.bootstrap.seed

Everything it creates is synthetic. It does nothing if users already exist.
"""

import asyncio
from datetime import datetime, timedelta
from random import Random

from fraudlens.bootstrap.container import Container, build_container
from fraudlens.modules.analyses.infrastructure.synthetic import synthesize
from fraudlens.modules.calls.domain.call import (
    Assignee,
    Call,
    CallLanguage,
    Reviewer,
    ReviewStatus,
    Scenario,
    Scores,
    Speaker,
    TranscriptSegment,
    Verdict,
)
from fraudlens.modules.calls.domain.ports import CallRepository
from fraudlens.modules.identity.domain.ports import UserRepository
from fraudlens.modules.identity.domain.user import User
from fraudlens.modules.notifications.domain.notification import (
    Notification,
    NotificationKind,
    NotificationRepository,
)
from fraudlens.shared.domain.actor import Role
from fraudlens.shared.domain.clock import new_id, utcnow

DEMO_PASSWORD = "demo1234"  # noqa: S105 - the public password of the demo accounts
DEMO_USERS = (
    ("researcher@fraudlens.dev", "Demo Researcher", "Astana IT University", Role.ANALYST),
    ("admin@fraudlens.dev", "Demo Administrator", "Astana IT University", Role.ADMIN),
    ("manager@fraudlens.dev", "Demo Research Lead", "Astana IT University", Role.MANAGER),
    ("annotator@fraudlens.dev", "Aigerim Annotator", "Astana IT University", Role.ANALYST),
    ("reviewer@fraudlens.dev", "Daniyar Reviewer", "Partner bank, anti-fraud unit", Role.ANALYST),
)
# The calls are spread so that all of them fall on the 14 calendar days of the dashboard timeline.
CORPUS_DAYS = 14


async def seed(container: Container, *, now: datetime | None = None, calls: int = 120) -> bool:
    """Returns False when the database already has users and nothing was done."""
    now = now or utcnow()
    async with container.uow() as uow:
        users = uow.repo(UserRepository)
        if await users.list():
            return False

        password_hash = container.hasher.hash(DEMO_PASSWORD)
        created = [
            User(
                id=new_id(),
                email=email,
                name=name,
                organization=organization,
                role=role,
                password_hash=password_hash,
            )
            for email, name, organization, role in DEMO_USERS
        ]
        for user in created:
            await users.add(user)
        researcher = Reviewer(id=created[0].id, name=created[0].name)

        analysts = [Assignee(id=user.id, name=user.name) for user in created if user.role is Role.ANALYST]

        rng = Random(2026)  # noqa: S311 - a reproducible corpus, not security
        call_repo = uow.repo(CallRepository)
        for index in range(calls):
            result, is_fraud = synthesize(rng)
            reviewed = rng.random() < 0.35
            ground_truth = Verdict.FRAUD if is_fraud else Verdict.LEGIT
            status = ReviewStatus.CONFIRMED_FRAUD if is_fraud else ReviewStatus.CONFIRMED_LEGIT
            await call_repo.add(
                Call(
                    id=await call_repo.next_id(),
                    started_at=now - timedelta(days=rng.uniform(0, CORPUS_DAYS - 1)),
                    duration_sec=result.duration_sec,
                    language=CallLanguage(result.language),
                    scenario=Scenario(result.scenario) if result.scenario else None,
                    scores=Scores(
                        text=result.text_score,
                        audio=result.audio_score,
                        spoof=result.spoof_score,
                        fused=result.fused_score,
                    ),
                    detection_delay_sec=result.detection_delay_sec,
                    transcript=tuple(
                        TranscriptSegment(
                            offset_sec=segment.offset_sec,
                            speaker=Speaker(segment.speaker) if segment.speaker else None,
                            text=segment.text,
                            flagged=segment.flagged,
                            risk=segment.risk,
                        )
                        for segment in result.transcript
                    ),
                    review_status=status if reviewed else ReviewStatus.PENDING,
                    reviewed_by=researcher if reviewed else None,
                    # Reviewed calls stay with their reviewer. Of the others every second one waits
                    # for the manager, and the rest are shared between the analysts.
                    assignee=analysts[0]
                    if reviewed
                    else analysts[index // 2 % len(analysts)]
                    if index % 2
                    else None,
                    ground_truth=ground_truth,
                )
            )

        notifications = uow.repo(NotificationRepository)
        for user in created:
            await notifications.add(
                Notification(
                    id=new_id(),
                    user_id=user.id,
                    kind=NotificationKind.WARNING,
                    title="High-risk calls are waiting",
                    body="Several calls with a fused score above 0.8 have not been reviewed yet.",
                    created_at=now - timedelta(minutes=35),
                )
            )
            await notifications.add(
                Notification(
                    id=new_id(),
                    user_id=user.id,
                    kind=NotificationKind.INFO,
                    title="Corpus updated",
                    body="New synthetic calls were added to the demo corpus.",
                    created_at=now - timedelta(hours=5),
                    read=True,
                )
            )
        await uow.commit()
    return True


async def _main() -> None:
    container = build_container()
    try:
        done = await seed(container)
    finally:
        await container.close()
    print(
        "Seeded the demo accounts and the synthetic corpus."
        if done
        else "The database is not empty; skipped."
    )


if __name__ == "__main__":
    asyncio.run(_main())
