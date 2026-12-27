from fastapi import APIRouter, Response

from fraudlens.modules.corpus.application.get_corpus import GetCorpus
from fraudlens.shared.api.auth import CurrentActor
from fraudlens.shared.domain.actor import Role


def build_router(*, get_corpus: GetCorpus) -> APIRouter:
    router = APIRouter(tags=["corpus"])

    # The file already has the shape of the contract, so its bytes are sent as they are:
    # parsing and validating thousands of utterances on every request would only cost time.
    @router.get("/corpus", operation_id="getCorpus", response_class=Response)
    async def get_corpus_(actor: CurrentActor) -> Response:
        actor.require(Role.ANALYST, Role.MANAGER)
        return Response(await get_corpus(), media_type="application/json")

    return router
