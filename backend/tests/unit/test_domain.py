from datetime import UTC, datetime

import pytest

from fraudlens.modules.analyses.domain.analysis import Analysis, AnalysisStatus, audio_suffix
from fraudlens.modules.calls.domain.call import Call, CallLanguage, ReviewStatus, Scenario, Scores, Verdict
from fraudlens.modules.calls.events import CallReviewed
from fraudlens.modules.identity.domain.user import User
from fraudlens.shared.domain.actor import Actor, Role
from fraudlens.shared.domain.errors import Conflict, Forbidden, Invalid, UnsupportedMedia

NOW = datetime(2026, 12, 1, tzinfo=UTC)
ANALYST = Actor(id="u-1", name="Ann", role=Role.ANALYST)
ADMIN = Actor(id="u-2", name="Adam", role=Role.ADMIN)


def make_call(fused: float = 0.9, **kwargs: object) -> Call:
    return Call(
        id="C-1",
        started_at=NOW,
        duration_sec=30,
        language=CallLanguage.RU,
        scenario=Scenario.BANK,
        scores=Scores(text=0.8, audio=0.7, spoof=0.1, fused=fused),
        detection_delay_sec=12.0,
        **kwargs,  # type: ignore[arg-type]
    )


def test_verdict_follows_the_fused_score() -> None:
    assert make_call(fused=0.5).predicted is Verdict.FRAUD
    assert make_call(fused=0.49).predicted is Verdict.LEGIT


def test_a_legit_call_has_no_detection_delay() -> None:
    assert make_call(fused=0.9).detection_delay_sec == 12.0
    assert make_call(fused=0.1).detection_delay_sec is None


def test_scores_outside_the_unit_interval_are_rejected() -> None:
    with pytest.raises(Invalid):
        Scores(text=1.2, audio=0, spoof=0, fused=0)


def test_review_sets_the_status_and_records_an_event() -> None:
    call = make_call(uploaded_by="u-9")
    call.review(Verdict.LEGIT, by=ANALYST)

    assert call.review_status is ReviewStatus.CONFIRMED_LEGIT
    assert call.reviewed_by is not None and call.reviewed_by.name == "Ann"
    assert call.pull_events() == [
        CallReviewed(call_id="C-1", label="legit", reviewer_id="u-1", reviewer_name="Ann", uploaded_by="u-9")
    ]
    assert call.pull_events() == []


def make_user(user_id: str = "u-1") -> User:
    return User(id=user_id, email="a@b.kz", name="Ann", organization="", role=Role.ANALYST, password_hash="x")


def test_only_an_administrator_changes_roles_and_never_their_own() -> None:
    with pytest.raises(Forbidden):
        make_user("u-3").change_role(Role.ADMIN, by=ANALYST)
    with pytest.raises(Conflict) as own:
        make_user(ADMIN.id).change_role(Role.ANALYST, by=ADMIN)
    assert own.value.code == "own_role"

    user = make_user("u-3")
    user.change_role(Role.ADMIN, by=ADMIN)
    assert user.role is Role.ADMIN


def test_profile_name_cannot_be_blank() -> None:
    with pytest.raises(Invalid):
        make_user().update_profile(name="   ", organization=None)


def test_audio_suffix_accepts_known_formats_only() -> None:
    assert audio_suffix("Call.WAV") == ".wav"
    for name in ("notes.txt", "noextension", "archive.wav.exe"):
        with pytest.raises(UnsupportedMedia):
            audio_suffix(name)


def test_a_finished_analysis_cannot_change_again() -> None:
    analysis = Analysis(
        id="a-1", file_name="c.wav", audio_key="k.wav", requested_by="u-1", analyzer="stub", created_at=NOW
    )
    analysis.start("stub")
    analysis.fail("broken", now=NOW)

    assert analysis.status is AnalysisStatus.FAILED
    with pytest.raises(Conflict):
        analysis.start("stub")
    with pytest.raises(Conflict):
        analysis.fail("again", now=NOW)
