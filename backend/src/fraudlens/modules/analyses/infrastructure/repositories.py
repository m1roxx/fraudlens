from dataclasses import asdict
from typing import Any

from sqlalchemy import insert, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from fraudlens.modules.analyses.domain.analysis import Analysis, AnalysisStatus
from fraudlens.modules.analyses.infrastructure.tables import analyses
from fraudlens.shared.application.uow import Collect


def _to_analysis(row: Any) -> Analysis:
    return Analysis(**{**row._asdict(), "status": AnalysisStatus(row.status)})


def _to_row(analysis: Analysis) -> dict[str, Any]:
    return {**asdict(analysis), "status": analysis.status.value}


class SqlAnalysisRepository:
    def __init__(self, session: AsyncSession, collect: Collect) -> None:
        self._session, self._collect = session, collect

    async def get(self, analysis_id: str) -> Analysis | None:
        row = (await self._session.execute(select(analyses).where(analyses.c.id == analysis_id))).first()
        return _to_analysis(row) if row else None

    async def add(self, analysis: Analysis) -> None:
        await self._session.execute(insert(analyses).values(_to_row(analysis)))
        self._collect(analysis.pull_events())

    async def update(self, analysis: Analysis) -> None:
        values = _to_row(analysis)
        await self._session.execute(update(analyses).where(analyses.c.id == values.pop("id")).values(values))
        self._collect(analysis.pull_events())

    async def list_for_user(self, user_id: str) -> list[Analysis]:
        rows = await self._session.execute(
            select(analyses).where(analyses.c.requested_by == user_id).order_by(analyses.c.created_at.desc())
        )
        return [_to_analysis(row) for row in rows]

    async def list_unfinished(self) -> list[Analysis]:
        rows = await self._session.execute(
            select(analyses)
            .where(analyses.c.status.in_([AnalysisStatus.QUEUED.value, AnalysisStatus.PROCESSING.value]))
            .order_by(analyses.c.created_at)
        )
        return [_to_analysis(row) for row in rows]
