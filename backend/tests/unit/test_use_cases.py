"""Use cases on in-memory adapters: no database, no Redis, no files."""

from collections.abc import AsyncIterator
from dataclasses import replace

import pytest

from fraudlens.modules.analyses.application.process_analysis import ProcessAnalysis, RequeueUnfinished
from fraudlens.modules.analyses.application.queries import GetAnalysis
from fraudlens.modules.analyses.application.submit_analysis import SubmitAnalysis
from fraudlens.modules.analyses.domain.analysis import AnalysisResult, AnalysisStatus
from fraudlens.modules.calls.application.review_call import ReviewCall
from fraudlens.modules.calls.domain.call import ReviewStatus, Verdict
from fraudlens.modules.notifications.domain.notification import NotificationKind
from fraudlens.shared.domain.actor import Actor, Role
from fraudlens.shared.domain.errors import NotFound, UnsupportedMedia
from tests.fakes import FakeAnalyzer, Fakes

UPLOADER = Actor(id="u-1", name="Ann", role=Role.ANALYST)
OTHER = Actor(id="u-2", name="Bob", role=Role.ANALYST)
ADMIN = Actor(id="u-3", name="Adam", role=Role.ADMIN)

FRAUD = AnalysisResult(
    duration_sec=40,
    language="ru",
    scenario="bank",
    text_score=0.9,
    audio_score=0.8,
    spoof_score=0.1,
    fused_score=0.86,
    detection_delay_sec=11.0,
    transcript=((2.0, "caller", "Назовите код из SMS.", True), (8.0, "callee", "Какой код?", False)),
)


async def audio() -> AsyncIterator[bytes]:
    yield b"RIFF"


async def submit(fakes: Fakes, actor: Actor = UPLOADER, file_name: str = "call.wav") -> str:
    use_case = SubmitAnalysis(fakes.uow, fakes.storage, fakes.queue, analyzer_name="fake", max_bytes=1024)
    analysis = await use_case(actor, file_name=file_name, chunks=audio(), language_hint=None)
    return analysis.id


async def test_submit_stores_the_file_and_queues_the_job() -> None:
    fakes = Fakes()
    analysis_id = await submit(fakes)

    stored = fakes.store.analyses[analysis_id]
    assert stored.status is AnalysisStatus.QUEUED
    assert fakes.storage.files[stored.audio_key] == b"RIFF"
    assert fakes.queue.enqueued == [analysis_id]


async def test_submit_rejects_a_file_that_is_not_audio() -> None:
    fakes = Fakes()
    with pytest.raises(UnsupportedMedia):
        await submit(fakes, file_name="report.pdf")
    assert fakes.storage.files == {} and fakes.store.analyses == {}


async def test_a_finished_analysis_becomes_a_call_and_a_notification() -> None:
    """analyses -> calls -> analyses and notifications, through events only."""
    fakes = Fakes()
    analysis_id = await submit(fakes)

    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(FRAUD))(analysis_id)

    analysis = fakes.store.analyses[analysis_id]
    assert analysis.status is AnalysisStatus.DONE
    assert analysis.call_id == "C-1000"

    call = fakes.store.calls["C-1000"]
    assert call.predicted is Verdict.FRAUD
    assert call.uploaded_by == UPLOADER.id and call.analyzer == "fake"
    assert [segment.flagged for segment in call.transcript] == [True, False]

    [notification] = fakes.store.notifications
    assert notification.user_id == UPLOADER.id
    assert notification.kind is NotificationKind.WARNING
    assert "C-1000" in notification.body


async def test_processing_twice_creates_one_call() -> None:
    fakes = Fakes()
    analysis_id = await submit(fakes)
    process = ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(FRAUD))

    await process(analysis_id)
    await process(analysis_id)

    assert len(fakes.store.calls) == 1 and len(fakes.store.notifications) == 1


async def test_a_crashing_analyser_fails_the_job_and_tells_the_user() -> None:
    fakes = Fakes()
    analysis_id = await submit(fakes)

    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(RuntimeError("model exploded")))(analysis_id)

    analysis = fakes.store.analyses[analysis_id]
    assert analysis.status is AnalysisStatus.FAILED
    # Internal details stay in the log.
    assert analysis.error == "The recording could not be analysed."
    assert fakes.store.calls == {}
    assert [n.kind for n in fakes.store.notifications] == [NotificationKind.ERROR]


async def test_a_result_the_calls_module_rejects_rolls_everything_back() -> None:
    fakes = Fakes()
    analysis_id = await submit(fakes)
    broken = replace(FRAUD, language="klingon")

    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(broken))(analysis_id)

    assert fakes.store.analyses[analysis_id].status is AnalysisStatus.FAILED
    assert fakes.store.calls == {}


async def test_only_the_requester_and_administrators_see_a_job() -> None:
    fakes = Fakes()
    analysis_id = await submit(fakes)
    get = GetAnalysis(fakes.uow)

    assert (await get(UPLOADER, analysis_id)).id == analysis_id
    assert (await get(ADMIN, analysis_id)).id == analysis_id
    with pytest.raises(NotFound):
        await get(OTHER, analysis_id)


async def test_requeue_puts_unfinished_jobs_back() -> None:
    fakes = Fakes()
    done, pending = await submit(fakes), await submit(fakes)
    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(FRAUD))(done)
    fakes.queue.enqueued.clear()

    assert await RequeueUnfinished(fakes.uow, fakes.queue)() == 1
    assert fakes.queue.enqueued == [pending]


async def test_a_review_by_someone_else_notifies_the_uploader() -> None:
    fakes = Fakes()
    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(FRAUD))(await submit(fakes))
    fakes.store.notifications.clear()
    review = ReviewCall(fakes.uow)

    await review(UPLOADER, "C-1000", Verdict.FRAUD)
    assert fakes.store.notifications == []  # no note about one's own review

    call = await review(OTHER, "C-1000", Verdict.LEGIT)
    assert call.review_status is ReviewStatus.CONFIRMED_LEGIT
    [notification] = fakes.store.notifications
    assert notification.user_id == UPLOADER.id and "Bob" in notification.body
