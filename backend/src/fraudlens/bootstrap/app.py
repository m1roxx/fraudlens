from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from fraudlens.bootstrap.container import Container, build_container
from fraudlens.modules.analyses.api.router import build_router as analyses_router
from fraudlens.modules.analyses.application.queries import GetAnalysis, ListAnalyses
from fraudlens.modules.analyses.application.submit_analysis import SubmitAnalysis
from fraudlens.modules.analytics.api.router import build_router as analytics_router
from fraudlens.modules.analytics.application.get_summary import GetSummary
from fraudlens.modules.analytics.infrastructure.statistics import SqlCallStatistics
from fraudlens.modules.calls.api.router import build_router as calls_router
from fraudlens.modules.calls.application.assign_call import AssignCall, ListAnalysts
from fraudlens.modules.calls.application.queries import GetCall, GetCallAudio, ListCalls
from fraudlens.modules.calls.application.review_call import ReviewCall
from fraudlens.modules.calls.infrastructure.analysts import SqlAnalystDirectory
from fraudlens.modules.corpus.api.router import build_router as corpus_router
from fraudlens.modules.corpus.application.get_corpus import GetCorpus
from fraudlens.modules.corpus.infrastructure.sources import EmptyCorpus, JsonFileCorpus
from fraudlens.modules.experiments.api.router import build_router as experiments_router
from fraudlens.modules.experiments.application.get_experiments import GetExperiments
from fraudlens.modules.experiments.infrastructure.sources import JsonFileExperiments, PlaceholderExperiments
from fraudlens.modules.identity.api.router import build_router as identity_router
from fraudlens.modules.identity.application.authenticate import Authenticate
from fraudlens.modules.identity.application.login import Login
from fraudlens.modules.identity.application.manage_users import ChangeUserRole, ListUsers
from fraudlens.modules.identity.application.profile import GetProfile, UpdateProfile
from fraudlens.modules.notifications.api.router import build_router as notifications_router
from fraudlens.modules.notifications.application.inbox import ListNotifications, MarkAllRead
from fraudlens.shared.api.errors import install_error_handlers

API_PREFIX = "/api/v1"


def create_app(container: Container | None = None) -> FastAPI:
    c = container or build_container()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        yield
        await c.close()

    app = FastAPI(
        title="FraudLens API",
        version="0.5.0",
        lifespan=lifespan,
        docs_url=f"{API_PREFIX}/docs",
        openapi_url=f"{API_PREFIX}/openapi.json",
        redoc_url=None,
    )
    app.state.container = c
    app.state.authenticator = Authenticate(c.uow, c.tokens)
    install_error_handlers(app)
    if c.settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=c.settings.cors_origins,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    experiments = (
        JsonFileExperiments(c.settings.experiments_file)
        if c.settings.experiments_file
        else PlaceholderExperiments()
    )
    corpus = JsonFileCorpus(c.settings.corpus_file) if c.settings.corpus_file else EmptyCorpus()
    analysts = SqlAnalystDirectory(c.session_factory)
    routers = [
        identity_router(
            login=Login(c.uow, c.hasher, c.tokens),
            get_profile=GetProfile(c.uow),
            update_profile=UpdateProfile(c.uow),
            list_users=ListUsers(c.uow),
            change_user_role=ChangeUserRole(c.uow),
        ),
        calls_router(
            list_calls=ListCalls(c.uow),
            get_call=GetCall(c.uow),
            get_call_audio=GetCallAudio(c.uow, c.storage),
            review_call=ReviewCall(c.uow),
            assign_call=AssignCall(c.uow, analysts),
            list_analysts=ListAnalysts(analysts),
        ),
        analyses_router(
            submit_analysis=SubmitAnalysis(
                c.uow,
                c.storage,
                c.queue,
                analyzer_name=c.analyzer.name,
                max_bytes=c.settings.max_upload_mb * 1024 * 1024,
            ),
            list_analyses=ListAnalyses(c.uow),
            get_analysis=GetAnalysis(c.uow),
        ),
        analytics_router(get_summary=GetSummary(SqlCallStatistics(c.session_factory))),
        corpus_router(get_corpus=GetCorpus(corpus)),
        experiments_router(get_experiments=GetExperiments(experiments)),
        notifications_router(list_notifications=ListNotifications(c.uow), mark_all_read=MarkAllRead(c.uow)),
    ]
    for router in routers:
        app.include_router(router, prefix=API_PREFIX)

    @app.get("/healthz", include_in_schema=False)
    async def healthz() -> dict[str, str]:
        return {"status": "ok"}

    return app
