from datetime import UTC, datetime, timedelta

from sqlalchemy import ColumnElement, Date, case, cast, column, func, select, table
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from fraudlens.modules.analytics.domain.summary import DayCount, Summary

# A read model: analytics queries the table of the calls module directly, by
# column names, without importing that module. It only reads.
calls = table(
    "calls",
    column("started_at"),
    column("predicted"),
    column("review_status"),
    column("detection_delay_sec"),
    column("scenario"),
    column("language"),
)


def _count_if(condition: ColumnElement[bool]) -> ColumnElement[int]:
    return func.coalesce(func.sum(case((condition, 1), else_=0)), 0)


class SqlCallStatistics:
    def __init__(self, session_factory: async_sessionmaker[AsyncSession]) -> None:
        self._session_factory = session_factory

    async def summary(self, *, now: datetime, days: int) -> Summary:
        today = now.astimezone(UTC).date()
        first_day = today - timedelta(days=days - 1)
        day = cast(func.timezone("UTC", calls.c.started_at), Date)

        async with self._session_factory() as session:
            totals = (
                await session.execute(
                    select(
                        func.count().label("total"),
                        _count_if(calls.c.predicted == "fraud").label("fraud"),
                        _count_if(calls.c.review_status == "pending").label("pending"),
                        func.avg(calls.c.detection_delay_sec).label("avg_delay"),
                    ).select_from(calls)
                )
            ).one()
            by_day = {
                row.day: row
                for row in await session.execute(
                    select(
                        day.label("day"),
                        _count_if(calls.c.predicted == "fraud").label("fraud"),
                        _count_if(calls.c.predicted == "legit").label("legit"),
                    )
                    .where(day >= first_day, day <= today)
                    .group_by(day)
                )
            }
            scenarios = await session.execute(
                select(calls.c.scenario, func.count().label("n"))
                .where(calls.c.scenario != "none")
                .group_by(calls.c.scenario)
                .order_by(func.count().desc(), calls.c.scenario)
            )
            languages = await session.execute(
                select(calls.c.language, func.count().label("n"))
                .group_by(calls.c.language)
                .order_by(func.count().desc(), calls.c.language)
            )
            timeline = []
            for offset in range(days):
                current = first_day + timedelta(days=offset)
                row = by_day.get(current)
                timeline.append(
                    DayCount(
                        date=current, fraud=int(row.fraud) if row else 0, legit=int(row.legit) if row else 0
                    )
                )
            return Summary(
                total_calls=totals.total,
                fraud_detected=int(totals.fraud),
                pending_review=int(totals.pending),
                reviewed=totals.total - int(totals.pending),
                avg_detection_delay_sec=round(float(totals.avg_delay or 0), 1),
                timeline=timeline,
                scenarios=[(row.scenario, row.n) for row in scenarios],
                languages=[(row.language, row.n) for row in languages],
            )
