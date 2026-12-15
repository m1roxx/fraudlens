from fastapi import APIRouter

from fraudlens.modules.experiments.application.get_experiments import GetExperiments
from fraudlens.shared.api.auth import CurrentActor
from fraudlens.shared.api.schemas import ApiModel


class ModelResultOut(ApiModel):
    id: str
    f1: float
    roc_auc: float
    eer: float
    delay_sec: float


class StreamingPointOut(ApiModel):
    window_sec: float
    f1: float
    delay_sec: float


class ExperimentsOut(ApiModel):
    synthetic: bool
    models: list[ModelResultOut]
    streaming: list[StreamingPointOut]


def build_router(*, get_experiments: GetExperiments) -> APIRouter:
    router = APIRouter(tags=["experiments"])

    @router.get("/experiments", operation_id="getExperiments")
    async def get_experiments_(_: CurrentActor) -> ExperimentsOut:
        return ExperimentsOut.model_validate(await get_experiments())

    return router
