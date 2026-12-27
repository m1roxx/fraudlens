"""Use cases on in-memory adapters: no database, no Redis, no files."""

from collections.abc import AsyncIterator
from dataclasses import replace

import pytest

from fraudlens.modules.analyses.application.process_analysis import ProcessAnalysis, RequeueUnfinished
from fraudlens.modules.analyses.application.queries import GetAnalysis, ListAnalyses
from fraudlens.modules.analyses.application.submit_analysis import SubmitAnalysis
from fraudlens.modules.analyses.domain.analysis import AnalysisResult, AnalysisStatus
from fraudlens.modules.analyses.events import Segment
from fraudlens.modules.calls.application.assign_call import AssignCall, ListAnalysts
from fraudlens.modules.calls.application.queries import GetCall, GetCallAudio, ListCalls
from fraudlens.modules.calls.application.review_call import ReviewCall
from fraudlens.modules.calls.domain.call import ReviewStatus, Verdict
from fraudlens.modules.calls.domain.ports import CallQuery
from fraudlens.modules.notifications.domain.notification import NotificationKind
from fraudlens.shared.domain.actor import Actor, Role
from fraudlens.shared.domain.errors import Forbidden, Invalid, NotFound, UnsupportedMedia
from tests.fakes import FakeAnalysts, FakeAnalyzer, Fakes

UPLOADER = Actor(id="u-1", name="Ann", role=Role.ANALYST)
OTHER = Actor(id="u-2", name="Bob", role=Role.ANALYST)
ADMIN = Actor(id="u-3", name="Adam", role=Role.ADMIN)
MANAGER = Actor(id="u-4", name="Mia", role=Role.MANAGER)
ANALYSTS = FakeAnalysts(**{UPLOADER.id: UPLOADER.name, OTHER.id: OTHER.name})

FRAUD = AnalysisResult(
    duration_sec=40,
    language="ru",
    scenario="bank",
    text_score=0.9,
    audio_score=0.8,
    spoof_score=0.1,
    fused_score=0.86,
    detection_delay_sec=11.0,
    transcript=(
        Segment(offset_sec=2.0, speaker="caller", text="Назовите код из SMS.", flagged=True),
        Segment(offset_sec=8.0, speaker="callee", text="Какой код?"),
    ),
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


async def test_an_analysis_above_the_time_limit_fails_instead_of_running_again() -> None:
    fakes = Fakes()
    analysis_id = await submit(fakes)
    slow = FakeAnalyzer(FRAUD, takes_sec=5)

    await ProcessAnalysis(fakes.uow, fakes.storage, slow, time_limit_sec=0.01)(analysis_id)

    analysis = fakes.store.analyses[analysis_id]
    assert analysis.status is AnalysisStatus.FAILED
    assert analysis.error == "The analysis took too long."


async def test_the_analyser_that_did_the_work_is_named() -> None:
    """The settings of the API and of the worker may differ; a scripted result must not look real."""
    fakes = Fakes()
    analysis_id = await submit(fakes)

    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(FRAUD, name="other"))(analysis_id)

    assert fakes.store.analyses[analysis_id].analyzer == "other"
    assert fakes.store.calls["C-1000"].analyzer == "other"


async def test_scores_without_a_model_stay_empty() -> None:
    fakes = Fakes()
    analysis_id = await submit(fakes)
    text_only = replace(
        FRAUD,
        scenario=None,
        audio_score=None,
        spoof_score=None,
        fused_score=0.9,
        transcript=(Segment(offset_sec=2.0, speaker=None, text="Назовите код из SMS.", risk=0.9),),
    )

    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(text_only))(analysis_id)

    call = fakes.store.calls["C-1000"]
    assert call.predicted is Verdict.FRAUD and call.scenario is None
    assert (call.scores.text, call.scores.audio, call.scores.spoof, call.scores.fused) == (
        0.9,
        None,
        None,
        0.9,
    )
    assert call.transcript[0].speaker is None and call.transcript[0].risk == 0.9


async def test_a_result_the_calls_module_rejects_rolls_everything_back() -> None:
    fakes = Fakes()
    analysis_id = await submit(fakes)
    broken = replace(FRAUD, language="klingon")

    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(broken))(analysis_id)

    assert fakes.store.analyses[analysis_id].status is AnalysisStatus.FAILED
    assert fakes.store.calls == {}


async def test_only_the_requester_and_managers_see_a_job() -> None:
    fakes = Fakes()
    analysis_id = await submit(fakes)
    get = GetAnalysis(fakes.uow)

    assert (await get(UPLOADER, analysis_id)).id == analysis_id
    assert (await get(MANAGER, analysis_id)).id == analysis_id
    with pytest.raises(NotFound):
        await get(OTHER, analysis_id)
    with pytest.raises(Forbidden):
        await get(ADMIN, analysis_id)
    with pytest.raises(Forbidden):
        await ListAnalyses(fakes.uow)(ADMIN)


async def test_an_administrator_cannot_upload_and_leaves_no_file() -> None:
    fakes = Fakes()
    with pytest.raises(Forbidden):
        await submit(fakes, actor=ADMIN)
    assert fakes.storage.files == {}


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

    call = await review(MANAGER, "C-1000", Verdict.LEGIT)
    assert call.review_status is ReviewStatus.CONFIRMED_LEGIT
    [notification] = fakes.store.notifications
    assert notification.user_id == UPLOADER.id and "Mia" in notification.body


async def test_a_call_is_open_to_its_uploader_its_assignee_and_managers() -> None:
    fakes = Fakes()
    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(FRAUD))(await submit(fakes))
    get, audio_of, list_calls = (
        GetCall(fakes.uow),
        GetCallAudio(fakes.uow, fakes.storage),
        ListCalls(fakes.uow),
    )
    review, assign = ReviewCall(fakes.uow), AssignCall(fakes.uow, ANALYSTS)

    for actor in (UPLOADER, MANAGER):
        assert (await get(actor, "C-1000")).id == "C-1000"
        assert (await list_calls(actor, CallQuery())).total == 1

    # Another analyst cannot tell the call from a missing one, whatever they try.
    for attempt in (get(OTHER, "C-1000"), audio_of(OTHER, "C-1000"), review(OTHER, "C-1000", Verdict.LEGIT)):
        with pytest.raises(NotFound):
            await attempt
    assert (await list_calls(OTHER, CallQuery())).total == 0
    # An administrator has no access to calls at all.
    for refused in (get(ADMIN, "C-1000"), audio_of(ADMIN, "C-1000"), list_calls(ADMIN, CallQuery())):
        with pytest.raises(Forbidden):
            await refused

    await assign(MANAGER, "C-1000", OTHER.id)
    assert (await get(OTHER, "C-1000")).id == "C-1000"
    assert (await list_calls(OTHER, CallQuery())).total == 1

    # Taking the call back closes it again.
    await assign(MANAGER, "C-1000", None)
    with pytest.raises(NotFound):
        await get(OTHER, "C-1000")


async def test_an_assignment_notifies_the_analyst_once() -> None:
    fakes = Fakes()
    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(FRAUD))(await submit(fakes))
    fakes.store.notifications.clear()
    assign = AssignCall(fakes.uow, ANALYSTS)

    await assign(MANAGER, "C-1000", OTHER.id)
    await assign(MANAGER, "C-1000", OTHER.id)

    [notification] = fakes.store.notifications
    assert notification.user_id == OTHER.id and "C-1000" in notification.body


async def test_only_managers_assign_and_only_to_analysts() -> None:
    fakes = Fakes()
    await ProcessAnalysis(fakes.uow, fakes.storage, FakeAnalyzer(FRAUD))(await submit(fakes))
    assign = AssignCall(fakes.uow, ANALYSTS)

    for actor in (UPLOADER, ADMIN):
        with pytest.raises(Forbidden):
            await assign(actor, "C-1000", OTHER.id)
        with pytest.raises(Forbidden):
            await ListAnalysts(ANALYSTS)(actor)
    with pytest.raises(Invalid):
        await assign(MANAGER, "C-1000", ADMIN.id)
    with pytest.raises(NotFound):
        await assign(MANAGER, "C-9999", OTHER.id)
    assert fakes.store.calls["C-1000"].assignee is None
