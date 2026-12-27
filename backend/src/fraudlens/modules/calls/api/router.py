from typing import Annotated

from fastapi import APIRouter, Query
from fastapi.responses import FileResponse

from fraudlens.modules.calls.api.schemas import (
    AnalystWorkloadOut,
    AssignmentIn,
    CallDetailOut,
    CallPageOut,
    CallSummaryOut,
    ReviewIn,
)
from fraudlens.modules.calls.application.assign_call import AssignCall, ListAnalysts
from fraudlens.modules.calls.application.queries import GetCall, GetCallAudio, ListCalls
from fraudlens.modules.calls.application.review_call import ReviewCall
from fraudlens.modules.calls.domain.call import CallLanguage, ReviewStatus
from fraudlens.modules.calls.domain.ports import CallQuery
from fraudlens.shared.api.auth import CurrentActor


def build_router(
    *,
    list_calls: ListCalls,
    get_call: GetCall,
    get_call_audio: GetCallAudio,
    review_call: ReviewCall,
    assign_call: AssignCall,
    list_analysts: ListAnalysts,
) -> APIRouter:
    router = APIRouter(tags=["calls"])

    @router.get("/calls", operation_id="listCalls")
    async def list_calls_(
        actor: CurrentActor,
        status: ReviewStatus | None = None,
        language: CallLanguage | None = None,
        q: Annotated[str, Query(max_length=200)] = "",
        assignee: str | None = None,
        page: Annotated[int, Query(ge=1)] = 1,
        page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 10,
    ) -> CallPageOut:
        result = await list_calls(
            actor,
            CallQuery(
                status=status, language=language, text=q, assignee=assignee, page=page, page_size=page_size
            ),
        )
        return CallPageOut(
            items=[CallSummaryOut.model_validate(call) for call in result.items],
            total=result.total,
            page=result.page,
            page_size=result.page_size,
        )

    @router.get("/calls/{call_id}", operation_id="getCall")
    async def get_call_(call_id: str, actor: CurrentActor) -> CallDetailOut:
        return CallDetailOut.from_call(await get_call(actor, call_id))

    @router.get("/calls/{call_id}/audio", operation_id="getCallAudio", response_class=FileResponse)
    async def get_call_audio_(call_id: str, actor: CurrentActor) -> FileResponse:
        return FileResponse(await get_call_audio(actor, call_id))

    @router.post("/calls/{call_id}/review", operation_id="reviewCall")
    async def review_call_(call_id: str, body: ReviewIn, actor: CurrentActor) -> CallDetailOut:
        return CallDetailOut.from_call(await review_call(actor, call_id, body.label))

    @router.put("/calls/{call_id}/assignment", operation_id="assignCall")
    async def assign_call_(call_id: str, body: AssignmentIn, actor: CurrentActor) -> CallSummaryOut:
        return CallSummaryOut.model_validate(await assign_call(actor, call_id, body.assignee_id))

    @router.get("/analysts", operation_id="listAnalysts")
    async def list_analysts_(actor: CurrentActor) -> list[AnalystWorkloadOut]:
        return [AnalystWorkloadOut.model_validate(analyst) for analyst in await list_analysts(actor)]

    return router
