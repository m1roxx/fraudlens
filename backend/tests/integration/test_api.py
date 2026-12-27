import io
import wave

from httpx import AsyncClient

from fraudlens.bootstrap.container import Container
from fraudlens.modules.analyses.application.process_analysis import ProcessAnalysis
from fraudlens.modules.analyses.domain.analysis import AnalysisResult
from fraudlens.modules.analyses.events import Segment
from tests.fakes import FakeAnalyzer
from tests.integration.conftest import assert_error, assert_matches, run_worker, sign_in


def wav(seconds: int = 3) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as recording:
        recording.setnchannels(1)
        recording.setsampwidth(2)
        recording.setframerate(8000)
        recording.writeframes(b"\x00\x00" * 8000 * seconds)
    return buffer.getvalue()


# --- auth and users ---------------------------------------------------------


async def test_login_returns_a_token_and_the_user(anonymous: AsyncClient) -> None:
    body = await sign_in(anonymous, "  Researcher@FraudLens.dev ")
    assert_matches("LoginResponse", body)
    assert body["user"]["role"] == "analyst"

    me = await anonymous.get("/users/me")
    assert me.status_code == 200
    assert_matches("User", me.json())


async def test_wrong_password_and_missing_token_are_401(anonymous: AsyncClient) -> None:
    wrong = await anonymous.post("/auth/login", json={"email": "admin@fraudlens.dev", "password": "nope"})
    assert_error(wrong, 401, "invalid_credentials")
    assert_error(await anonymous.get("/calls"), 401, "unauthorized")
    assert_error(
        await anonymous.get("/calls", headers={"Authorization": "Bearer garbage"}), 401, "unauthorized"
    )


async def test_invalid_body_is_a_422_in_the_error_shape(anonymous: AsyncClient) -> None:
    assert_error(await anonymous.post("/auth/login", json={"email": "not-an-email"}), 422, "validation_error")


async def test_profile_update(analyst: AsyncClient) -> None:
    response = await analyst.patch("/users/me", json={"name": "New Name"})
    assert response.status_code == 200
    assert response.json()["name"] == "New Name"
    assert (await analyst.get("/users/me")).json()["name"] == "New Name"


async def test_users_page_is_for_administrators(analyst: AsyncClient) -> None:
    assert_error(await analyst.get("/users"), 403, "forbidden")
    assert_error(await analyst.patch("/users/whoever", json={"role": "admin"}), 403, "forbidden")


async def test_admin_changes_roles_but_not_their_own(admin: AsyncClient) -> None:
    users = (await admin.get("/users")).json()
    assert len(users) == 5
    for user in users:
        assert_matches("User", user)
    me = next(user for user in users if user["role"] == "admin")
    other = next(user for user in users if user["role"] == "analyst")

    promoted = await admin.patch(f"/users/{other['id']}", json={"role": "admin"})
    assert promoted.status_code == 200 and promoted.json()["role"] == "admin"
    assert_error(await admin.patch(f"/users/{me['id']}", json={"role": "analyst"}), 409, "own_role")
    assert_error(await admin.patch("/users/missing", json={"role": "admin"}), 404, "not_found")


# --- calls ------------------------------------------------------------------


async def test_calls_are_paged_newest_first(manager: AsyncClient) -> None:
    page = (await manager.get("/calls", params={"pageSize": 7})).json()
    assert_matches("CallPage", page)
    assert page["total"] == 30 and len(page["items"]) == 7 and page["pageSize"] == 7
    started = [call["startedAt"] for call in page["items"]]
    assert started == sorted(started, reverse=True)

    last = (await manager.get("/calls", params={"pageSize": 7, "page": 5})).json()
    assert len(last["items"]) == 2


async def test_calls_filters_and_search(manager: AsyncClient) -> None:
    kazakh = (await manager.get("/calls", params={"language": "kk", "pageSize": 100})).json()
    assert kazakh["total"] > 0 and {call["language"] for call in kazakh["items"]} == {"kk"}

    pending = (await manager.get("/calls", params={"status": "pending", "pageSize": 100})).json()
    assert {call["reviewStatus"] for call in pending["items"]} == {"pending"}

    by_id = (await manager.get("/calls", params={"q": "c-1004"})).json()
    assert [call["id"] for call in by_id["items"]] == ["C-1004"]

    by_text = (await manager.get("/calls", params={"q": "КОД ИЗ sms", "pageSize": 100})).json()
    assert by_text["total"] > 0 and {call["scenario"] for call in by_text["items"]} == {"bank"}

    # "%" is a literal character, not a wildcard.
    assert (await manager.get("/calls", params={"q": "%"})).json()["total"] == 0
    assert_error(await manager.get("/calls", params={"pageSize": 1000}), 422, "validation_error")


async def test_call_detail_hides_the_ground_truth(manager: AsyncClient) -> None:
    response = await manager.get("/calls/C-1000")
    assert response.status_code == 200
    detail = response.json()
    assert_matches("CallDetail", detail)
    assert detail["transcript"] and "groundTruth" not in detail and "ground_truth" not in detail
    assert detail["hasRecording"] is False  # the synthetic corpus has no audio
    assert_error(await manager.get("/calls/C-9999"), 404, "not_found")
    assert_error(await manager.get("/calls/C-1000/audio"), 404, "no_recording")


async def test_review_changes_the_call_and_the_dashboard(manager: AsyncClient) -> None:
    pending = (await manager.get("/calls", params={"status": "pending"})).json()["items"][0]
    before = (await manager.get("/analytics/summary")).json()

    reviewed = await manager.post(f"/calls/{pending['id']}/review", json={"label": "fraud"})
    assert reviewed.status_code == 200
    assert_matches("CallDetail", reviewed.json())
    assert reviewed.json()["reviewStatus"] == "confirmed_fraud"
    assert reviewed.json()["reviewedBy"] == "Demo Research Lead"

    after = (await manager.get("/analytics/summary")).json()
    assert after["pendingReview"] == before["pendingReview"] - 1
    assert after["reviewed"] == before["reviewed"] + 1
    assert_error(await manager.post("/calls/C-9999/review", json={"label": "fraud"}), 404, "not_found")


async def test_an_analyst_sees_only_their_calls(analyst: AsyncClient) -> None:
    me = (await analyst.get("/users/me")).json()
    mine = (await analyst.get("/calls", params={"pageSize": 100})).json()
    assert_matches("CallPage", mine)
    assert 0 < mine["total"] < 30 and {call["assignee"]["id"] for call in mine["items"]} == {me["id"]}
    # A filter cannot widen the list.
    assert (await analyst.get("/calls", params={"assignee": "none"})).json()["total"] == 0


async def test_a_manager_assigns_a_call(manager: AsyncClient) -> None:
    analysts = (await manager.get("/analysts")).json()
    for analyst in analysts:
        assert_matches("AnalystWorkload", analyst)
    assert [analyst["name"] for analyst in analysts] == [
        "Aigerim Annotator",
        "Daniyar Reviewer",
        "Demo Researcher",
    ]
    reviewer = analysts[1]
    unassigned = (await manager.get("/calls", params={"assignee": "none", "pageSize": 100})).json()
    assert unassigned["total"] > 0 and {call["assignee"] for call in unassigned["items"]} == {None}
    call_id = unassigned["items"][0]["id"]

    assigned = await manager.put(f"/calls/{call_id}/assignment", json={"assigneeId": reviewer["id"]})
    assert assigned.status_code == 200
    assert_matches("CallSummary", assigned.json())
    assert assigned.json()["assignee"] == {"id": reviewer["id"], "name": "Daniyar Reviewer"}
    after = (await manager.get("/analysts")).json()[1]
    assert after["total"] == reviewer["total"] + 1 and after["pending"] == reviewer["pending"] + 1
    theirs = (await manager.get("/calls", params={"assignee": reviewer["id"], "pageSize": 100})).json()
    assert call_id in {call["id"] for call in theirs["items"]} and theirs["total"] == after["total"]

    me = (await manager.get("/users/me")).json()
    wrong = await manager.put(f"/calls/{call_id}/assignment", json={"assigneeId": me["id"]})
    assert_error(wrong, 422, "not_an_analyst")
    assert_error(await manager.put(f"/calls/{call_id}/assignment", json={}), 422, "validation_error")

    await sign_in(manager, "reviewer@fraudlens.dev")
    assert (await manager.get(f"/calls/{call_id}")).status_code == 200
    assert call_id in (await manager.get("/notifications")).json()[0]["body"]
    await sign_in(manager, "annotator@fraudlens.dev")
    assert_error(await manager.get(f"/calls/{call_id}"), 404, "not_found")


# --- analytics, experiments, notifications -----------------------------------


async def test_summary_adds_up(analyst: AsyncClient) -> None:
    summary = (await analyst.get("/analytics/summary")).json()
    assert_matches("AnalyticsSummary", summary)
    assert summary["totalCalls"] == 30 == summary["pendingReview"] + summary["reviewed"]
    assert len(summary["timeline"]) == 14
    assert sum(day["fraud"] + day["legit"] for day in summary["timeline"]) == 30
    assert sum(day["fraud"] for day in summary["timeline"]) == summary["fraudDetected"]
    assert sum(item["count"] for item in summary["languages"]) == 30


async def test_corpus_matches_the_contract_and_needs_a_token(analyst: AsyncClient) -> None:
    corpus = (await analyst.get("/corpus")).json()
    assert_matches("Corpus", corpus)
    assert sum(len(dialogue["turns"]) for dialogue in corpus["dialogues"]) > 2000

    del analyst.headers["Authorization"]
    assert_error(await analyst.get("/corpus"), 401, "unauthorized")


async def test_experiments_are_marked_as_placeholders(manager: AsyncClient) -> None:
    report = (await manager.get("/experiments")).json()
    assert_matches("ExperimentsReport", report)
    assert report["synthetic"] is True and len(report["models"]) == 5


async def test_notifications_belong_to_one_user(analyst: AsyncClient) -> None:
    inbox = (await analyst.get("/notifications")).json()
    assert [item["read"] for item in inbox] == [False, True]
    for item in inbox:
        assert_matches("Notification", item)

    assert (await analyst.post("/notifications/read-all")).status_code == 204
    assert all(item["read"] for item in (await analyst.get("/notifications")).json())

    await sign_in(analyst, "admin@fraudlens.dev")
    assert [item["read"] for item in (await analyst.get("/notifications")).json()] == [False, True]


# --- audio analysis -----------------------------------------------------------


async def test_upload_analysis_call_and_notification(analyst: AsyncClient, seeded: Container) -> None:
    recording = wav(seconds=3)
    submitted = await analyst.post(
        "/analyses", files={"file": ("call.wav", recording, "audio/wav")}, data={"language": "kk"}
    )
    assert submitted.status_code == 202, submitted.text
    job = submitted.json()
    assert_matches("AnalysisJob", job)
    assert job["status"] == "queued" and job["analyzer"] == "stub" and job["callId"] is None

    await run_worker(seeded)

    done = (await analyst.get(f"/analyses/{job['id']}")).json()
    assert_matches("AnalysisJob", done)
    assert done["status"] == "done" and done["callId"] == "C-1030"
    assert [item["id"] for item in (await analyst.get("/analyses")).json()] == [job["id"]]

    call = (await analyst.get("/calls/C-1030")).json()
    assert_matches("CallDetail", call)
    assert call["language"] == "kk" and call["durationSec"] == 3 and call["reviewStatus"] == "pending"
    assert call["hasRecording"] is True
    assert (await analyst.get("/calls")).json()["items"][0]["id"] == "C-1030"

    audio = await analyst.get("/calls/C-1030/audio")
    assert audio.status_code == 200 and audio.content == recording

    newest = (await analyst.get("/notifications")).json()[0]
    assert newest["title"] == "Analysis finished" and "C-1030" in newest["body"]

    # Another analyst sees neither the job nor the call and its recording, a manager sees all of them.
    paths = (f"/analyses/{job['id']}", "/calls/C-1030", "/calls/C-1030/audio")
    await sign_in(analyst, "reviewer@fraudlens.dev")
    for path in paths:
        assert_error(await analyst.get(path), 404, "not_found")
    assert (await analyst.get("/analyses")).json() == []
    await sign_in(analyst, "manager@fraudlens.dev")
    for path in paths:
        assert (await analyst.get(path)).status_code == 200


async def test_scores_without_a_model_are_null_in_the_api(analyst: AsyncClient, seeded: Container) -> None:
    text_only = AnalysisResult(
        duration_sec=12,
        language="ru",
        scenario=None,
        text_score=0.9,
        audio_score=None,
        spoof_score=None,
        fused_score=0.9,
        detection_delay_sec=9.1,
        transcript=(
            Segment(offset_sec=1.2, speaker=None, text="Здравствуйте.", risk=0.2),
            Segment(offset_sec=4.5, speaker=None, text="Назовите код из SMS.", risk=0.9),
        ),
    )
    before = (await analyst.get("/analytics/summary")).json()
    job = (await analyst.post("/analyses", files={"file": ("call.wav", wav(), "audio/wav")})).json()
    await ProcessAnalysis(seeded.uow, seeded.storage, FakeAnalyzer(text_only, name="text"))(job["id"])

    assert (await analyst.get(f"/analyses/{job['id']}")).json()["analyzer"] == "text"
    call = (await analyst.get("/calls/C-1030")).json()
    assert_matches("CallDetail", call)
    assert call["scores"] == {"text": 0.9, "audio": None, "spoof": None, "fused": 0.9}
    assert call["scenario"] is None and call["predicted"] == "fraud" and call["detectionDelaySec"] == 9.1
    assert [(s["offsetSec"], s["speaker"], s["risk"]) for s in call["transcript"]] == [
        (1.2, None, 0.2),
        (4.5, None, 0.9),
    ]

    # The list and the dashboard work with such calls too; an unknown scenario is not counted.
    calls = (await analyst.get("/calls")).json()
    assert_matches("CallPage", calls)
    assert calls["items"][0]["scenario"] is None
    summary = (await analyst.get("/analytics/summary")).json()
    assert_matches("AnalyticsSummary", summary)
    assert summary["fraudDetected"] == before["fraudDetected"] + 1
    assert summary["scenarios"] == before["scenarios"]


async def test_upload_limits(analyst: AsyncClient, seeded: Container) -> None:
    not_audio = await analyst.post("/analyses", files={"file": ("notes.txt", b"hello", "text/plain")})
    assert_error(not_audio, 415, "unsupported_media")

    too_large = await analyst.post(
        "/analyses", files={"file": ("big.wav", b"0" * (1024 * 1024 + 1), "audio/wav")}
    )
    assert_error(too_large, 413, "payload_too_large")

    bad_language = await analyst.post(
        "/analyses", files={"file": ("call.wav", wav(), "audio/wav")}, data={"language": "en"}
    )
    assert_error(bad_language, 422, "invalid")
    assert_error(await analyst.post("/analyses"), 422, "validation_error")

    # Nothing of the rejected uploads is left behind.
    assert (await analyst.get("/analyses")).json() == []
    assert list(seeded.settings.storage_dir.iterdir()) == []
