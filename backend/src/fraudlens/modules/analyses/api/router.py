from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, File, Form, UploadFile

from fraudlens.modules.analyses.api.schemas import AnalysisOut
from fraudlens.modules.analyses.application.queries import GetAnalysis, ListAnalyses
from fraudlens.modules.analyses.application.submit_analysis import SubmitAnalysis
from fraudlens.shared.api.auth import CurrentActor

CHUNK_BYTES = 1024 * 1024


async def _chunks(file: UploadFile) -> AsyncIterator[bytes]:
    while chunk := await file.read(CHUNK_BYTES):
        yield chunk


def build_router(
    *, submit_analysis: SubmitAnalysis, list_analyses: ListAnalyses, get_analysis: GetAnalysis
) -> APIRouter:
    router = APIRouter(tags=["analyses"])

    @router.post("/analyses", operation_id="submitAnalysis", status_code=202)
    async def submit_analysis_(
        actor: CurrentActor,
        file: Annotated[UploadFile, File()],
        language: Annotated[str | None, Form()] = None,
    ) -> AnalysisOut:
        analysis = await submit_analysis(
            actor, file_name=file.filename or "", chunks=_chunks(file), language_hint=language
        )
        return AnalysisOut.model_validate(analysis)

    @router.get("/analyses", operation_id="listAnalyses")
    async def list_analyses_(actor: CurrentActor) -> list[AnalysisOut]:
        return [AnalysisOut.model_validate(analysis) for analysis in await list_analyses(actor)]

    @router.get("/analyses/{analysis_id}", operation_id="getAnalysis")
    async def get_analysis_(analysis_id: str, actor: CurrentActor) -> AnalysisOut:
        return AnalysisOut.model_validate(await get_analysis(actor, analysis_id))

    return router
