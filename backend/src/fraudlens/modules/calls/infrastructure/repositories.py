from collections import defaultdict
from typing import Any

from sqlalchemy import exists, func, insert, select, update
from sqlalchemy.ext.asyncio import AsyncSession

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
from fraudlens.modules.calls.domain.ports import UNASSIGNED, CallQuery
from fraudlens.modules.calls.infrastructure.tables import call_number_seq, calls, transcript_segments
from fraudlens.shared.application.uow import Collect
from fraudlens.shared.domain.pagination import Page


def _to_call(row: Any, transcript: list[TranscriptSegment]) -> Call:
    return Call(
        id=row.id,
        started_at=row.started_at,
        duration_sec=row.duration_sec,
        language=CallLanguage(row.language),
        scenario=Scenario(row.scenario) if row.scenario else None,
        scores=Scores(
            text=row.score_text, audio=row.score_audio, spoof=row.score_spoof, fused=row.score_fused
        ),
        detection_delay_sec=row.detection_delay_sec,
        transcript=tuple(transcript),
        review_status=ReviewStatus(row.review_status),
        reviewed_by=Reviewer(id=row.reviewed_by_id, name=row.reviewed_by_name)
        if row.reviewed_by_id
        else None,
        assignee=Assignee(id=row.assignee_id, name=row.assignee_name) if row.assignee_id else None,
        ground_truth=Verdict(row.ground_truth) if row.ground_truth else None,
        uploaded_by=row.uploaded_by,
        audio_key=row.audio_key,
        analyzer=row.analyzer,
    )


def _to_row(call: Call) -> dict[str, Any]:
    return {
        "id": call.id,
        "started_at": call.started_at,
        "duration_sec": call.duration_sec,
        "language": call.language.value,
        "scenario": call.scenario.value if call.scenario else None,
        "score_text": call.scores.text,
        "score_audio": call.scores.audio,
        "score_spoof": call.scores.spoof,
        "score_fused": call.scores.fused,
        "predicted": call.predicted.value,
        "detection_delay_sec": call.detection_delay_sec,
        "review_status": call.review_status.value,
        "reviewed_by_id": call.reviewed_by.id if call.reviewed_by else None,
        "reviewed_by_name": call.reviewed_by.name if call.reviewed_by else None,
        "assignee_id": call.assignee.id if call.assignee else None,
        "assignee_name": call.assignee.name if call.assignee else None,
        "ground_truth": call.ground_truth.value if call.ground_truth else None,
        "uploaded_by": call.uploaded_by,
        "audio_key": call.audio_key,
        "analyzer": call.analyzer,
    }


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class SqlCallRepository:
    def __init__(self, session: AsyncSession, collect: Collect) -> None:
        self._session, self._collect = session, collect

    async def next_id(self) -> str:
        number = await self._session.scalar(select(call_number_seq.next_value()))
        return f"C-{number}"

    async def get(self, call_id: str) -> Call | None:
        row = (await self._session.execute(select(calls).where(calls.c.id == call_id))).first()
        if row is None:
            return None
        return _to_call(row, (await self._transcripts([call_id]))[call_id])

    async def add(self, call: Call) -> None:
        await self._session.execute(insert(calls).values(_to_row(call)))
        if call.transcript:
            await self._session.execute(
                insert(transcript_segments),
                [
                    {
                        "call_id": call.id,
                        "position": position,
                        "offset_sec": segment.offset_sec,
                        "speaker": segment.speaker.value if segment.speaker else None,
                        "text": segment.text,
                        "flagged": segment.flagged,
                        "risk": segment.risk,
                    }
                    for position, segment in enumerate(call.transcript)
                ],
            )
        self._collect(call.pull_events())

    async def update(self, call: Call) -> None:
        # The transcript never changes after the call is added.
        values = _to_row(call)
        await self._session.execute(update(calls).where(calls.c.id == values.pop("id")).values(values))
        self._collect(call.pull_events())

    async def search(self, query: CallQuery) -> Page[Call]:
        conditions = []
        if query.status:
            conditions.append(calls.c.review_status == query.status.value)
        if query.language:
            conditions.append(calls.c.language == query.language.value)
        if query.assignee:
            conditions.append(
                calls.c.assignee_id.is_(None)
                if query.assignee == UNASSIGNED
                else calls.c.assignee_id == query.assignee
            )
        if query.open_to_analyst:
            conditions.append(
                (calls.c.assignee_id == query.open_to_analyst)
                | (calls.c.uploaded_by == query.open_to_analyst)
            )
        if text := query.text.strip():
            pattern = f"%{_escape_like(text)}%"
            in_transcript = exists().where(
                transcript_segments.c.call_id == calls.c.id,
                transcript_segments.c.text.ilike(pattern, escape="\\"),
            )
            conditions.append(calls.c.id.ilike(pattern, escape="\\") | in_transcript)

        total = await self._session.scalar(select(func.count()).select_from(calls).where(*conditions))
        rows = (
            await self._session.execute(
                select(calls)
                .where(*conditions)
                .order_by(calls.c.started_at.desc(), calls.c.id)
                .limit(query.page_size)
                .offset((query.page - 1) * query.page_size)
            )
        ).all()
        transcripts = await self._transcripts([row.id for row in rows])
        return Page(
            items=[_to_call(row, transcripts[row.id]) for row in rows],
            total=total or 0,
            page=query.page,
            page_size=query.page_size,
        )

    async def _transcripts(self, call_ids: list[str]) -> defaultdict[str, list[TranscriptSegment]]:
        result: defaultdict[str, list[TranscriptSegment]] = defaultdict(list)
        if not call_ids:
            return result
        rows = await self._session.execute(
            select(transcript_segments)
            .where(transcript_segments.c.call_id.in_(call_ids))
            .order_by(transcript_segments.c.call_id, transcript_segments.c.position)
        )
        for row in rows:
            result[row.call_id].append(
                TranscriptSegment(
                    offset_sec=row.offset_sec,
                    speaker=Speaker(row.speaker) if row.speaker else None,
                    text=row.text,
                    flagged=row.flagged,
                    risk=row.risk,
                )
            )
        return result
