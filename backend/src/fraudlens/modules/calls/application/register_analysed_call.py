from fraudlens.modules.analyses.events import AnalysisCompleted
from fraudlens.modules.calls.domain.call import (
    Call,
    CallLanguage,
    Scenario,
    Scores,
    Speaker,
    TranscriptSegment,
)
from fraudlens.modules.calls.domain.ports import CallRepository
from fraudlens.modules.calls.events import CallRegistered
from fraudlens.shared.application.uow import UnitOfWork


async def register_analysed_call(event: AnalysisCompleted, uow: UnitOfWork) -> None:
    """Reaction to a finished analysis: its result becomes a call of the corpus."""
    calls = uow.repo(CallRepository)
    call = Call(
        id=await calls.next_id(),
        started_at=event.completed_at,
        duration_sec=event.duration_sec,
        language=CallLanguage(event.language),
        scenario=Scenario(event.scenario) if event.scenario else None,
        scores=Scores(
            text=event.text_score, audio=event.audio_score, spoof=event.spoof_score, fused=event.fused_score
        ),
        detection_delay_sec=event.detection_delay_sec,
        transcript=tuple(
            TranscriptSegment(
                offset_sec=segment.offset_sec,
                speaker=Speaker(segment.speaker) if segment.speaker else None,
                text=segment.text,
                flagged=segment.flagged,
                risk=segment.risk,
            )
            for segment in event.transcript
        ),
        uploaded_by=event.requested_by,
        audio_key=event.audio_key,
        analyzer=event.analyzer,
    )
    await calls.add(call)
    uow.collect(
        [
            CallRegistered(
                call_id=call.id,
                analysis_id=event.analysis_id,
                uploaded_by=event.requested_by,
                predicted=call.predicted.value,
                fused_score=call.scores.fused,
            )
        ]
    )
