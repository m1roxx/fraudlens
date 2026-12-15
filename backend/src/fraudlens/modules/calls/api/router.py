from typing import Annotated

from fastapi import APIRouter, Query
from fastapi.responses import FileResponse

from fraudlens.modules.calls.api.schemas import CallDetailOut, CallPageOut, CallSummaryOut, ReviewIn
from fraudlens.modules.calls.application.queries import GetCall, GetCallAudio, ListCalls
from fraudlens.modules.calls.application.review_call import ReviewCall
from fraudlens.modules.calls.domain.call import CallLanguage, ReviewStatus
from fraudlens.modules.calls.domain.ports import CallQuery
from fraudlens.shared.api.auth import CurrentActor


def build_router(
    *, list_calls: ListCalls, get_call: GetCall, get_call_audio: GetCallAudio, review_call: ReviewCall
) -> APIRouter:
    router = APIRouter(tags=["calls"])

    @router.get("/calls", operation_id="listCalls")
    async def list_calls_(
        _: CurrentActor,
        status: ReviewStatus | None = None,
        language: CallLanguage | None = None,
        q: Annotated[str, Query(max_length=200)] = "",
        page: Annotated[int, Query(ge=1)] = 1,
        page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 10,
    ) -> CallPageOut:
        result = await list_calls(
            CallQuery(status=status, language=language, text=q, page=page, page_size=page_size)
        )
        return CallPageOut(
            items=[CallSummaryOut.model_validate(call) for call in result.items],
            total=result.total,
            page=result.page,
            page_size=result.page_size,
        )

    @router.get("/calls/{call_id}", operation_id="getCall")
    async def get_call_(call_id: str, _: CurrentActor) -> CallDetailOut:
        return CallDetailOut.from_call(await get_call(call_id))

    @router.get("/calls/{call_id}/audio", operation_id="getCallAudio", response_class=FileResponse)
    async def get_call_audio_(call_id: str, _: CurrentActor) -> FileResponse:
        return FileResponse(await get_call_audio(call_id))

    @router.post("/calls/{call_id}/review", operation_id="reviewCall")
    async def review_call_(call_id: str, body: ReviewIn, actor: CurrentActor) -> CallDetailOut:
        return CallDetailOut.from_call(await review_call(actor, call_id, body.label))

    return router
