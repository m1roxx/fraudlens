from datetime import date

from fastapi import APIRouter

from fraudlens.modules.analytics.application.get_summary import GetSummary
from fraudlens.shared.api.auth import CurrentActor
from fraudlens.shared.api.schemas import ApiModel


class DayCountOut(ApiModel):
    date: date
    fraud: int
    legit: int


class ScenarioCountOut(ApiModel):
    scenario: str
    count: int


class LanguageCountOut(ApiModel):
    language: str
    count: int


class SummaryOut(ApiModel):
    total_calls: int
    fraud_detected: int
    pending_review: int
    reviewed: int
    avg_detection_delay_sec: float
    timeline: list[DayCountOut]
    scenarios: list[ScenarioCountOut]
    languages: list[LanguageCountOut]


def build_router(*, get_summary: GetSummary) -> APIRouter:
    router = APIRouter(tags=["analytics"])

    @router.get("/analytics/summary", operation_id="getAnalyticsSummary")
    async def get_analytics_summary(_: CurrentActor) -> SummaryOut:
        summary = await get_summary()
        return SummaryOut(
            total_calls=summary.total_calls,
            fraud_detected=summary.fraud_detected,
            pending_review=summary.pending_review,
            reviewed=summary.reviewed,
            avg_detection_delay_sec=summary.avg_detection_delay_sec,
            timeline=[DayCountOut.model_validate(day) for day in summary.timeline],
            scenarios=[ScenarioCountOut(scenario=name, count=count) for name, count in summary.scenarios],
            languages=[LanguageCountOut(language=name, count=count) for name, count in summary.languages],
        )

    return router
