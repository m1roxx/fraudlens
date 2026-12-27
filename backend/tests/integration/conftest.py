"""API tests on a real PostgreSQL; only Redis and the worker are replaced.

The database comes from FRAUDLENS_TEST_DATABASE_URL. Its tables are dropped
and created again, so never point it at a database with data.
"""

import os
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any

import pytest
import yaml
from httpx import ASGITransport, AsyncClient
from jsonschema import Draft202012Validator
from sqlalchemy import text

from fraudlens.bootstrap.app import create_app
from fraudlens.bootstrap.container import Container, build_container
from fraudlens.bootstrap.seed import DEMO_PASSWORD, seed
from fraudlens.modules.analyses.application.process_analysis import ProcessAnalysis
from fraudlens.shared.infrastructure.db import metadata
from fraudlens.shared.infrastructure.settings import Settings

TEST_DATABASE_URL = os.environ.get(
    "FRAUDLENS_TEST_DATABASE_URL", "postgresql+asyncpg://fraudlens:fraudlens@localhost:5432/fraudlens_test"
)
CONTRACT = yaml.safe_load((Path(__file__).parents[3] / "api" / "openapi.yaml").read_text(encoding="utf-8"))


class InlineQueue:
    """Remembers the jobs; ``run_worker`` then processes them as the worker would."""

    def __init__(self) -> None:
        self.jobs: list[str] = []

    async def enqueue(self, analysis_id: str) -> None:
        self.jobs.append(analysis_id)


@pytest.fixture(scope="session")
async def container(tmp_path_factory: pytest.TempPathFactory) -> AsyncIterator[Container]:
    settings = Settings(
        database_url=TEST_DATABASE_URL,
        secret_key="test-secret-key-that-is-long-enough-for-hs256",
        storage_dir=tmp_path_factory.mktemp("audio"),
        max_upload_mb=1,
        corpus_file=Path(__file__).parents[3] / "data" / "corpus.json",
        _env_file=None,  # type: ignore[call-arg]
    )
    container = build_container(settings, queue=InlineQueue())
    try:
        async with container.engine.begin() as connection:
            await connection.run_sync(metadata.drop_all)
            await connection.run_sync(metadata.create_all)
    except OSError as error:
        pytest.skip(f"PostgreSQL is not reachable at {TEST_DATABASE_URL}: {error}")
    yield container
    await container.close()


@pytest.fixture
async def seeded(container: Container) -> Container:
    tables = ", ".join(table.name for table in metadata.sorted_tables)
    async with container.engine.begin() as connection:
        await connection.execute(text(f"TRUNCATE {tables}"))
        await connection.execute(text("ALTER SEQUENCE call_number_seq RESTART"))
    assert isinstance(container.queue, InlineQueue)
    container.queue.jobs.clear()
    for recording in container.settings.storage_dir.iterdir():
        recording.unlink()
    await seed(container, calls=30)
    return container


@pytest.fixture
async def anonymous(seeded: Container) -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=create_app(seeded))
    async with AsyncClient(transport=transport, base_url="http://test/api/v1") as client:
        yield client


async def sign_in(client: AsyncClient, email: str) -> dict[str, Any]:
    response = await client.post("/auth/login", json={"email": email, "password": DEMO_PASSWORD})
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    client.headers["Authorization"] = f"Bearer {body['token']}"
    return body


@pytest.fixture
async def analyst(anonymous: AsyncClient) -> AsyncClient:
    await sign_in(anonymous, "researcher@fraudlens.dev")
    return anonymous


@pytest.fixture
async def manager(anonymous: AsyncClient) -> AsyncClient:
    await sign_in(anonymous, "manager@fraudlens.dev")
    return anonymous


@pytest.fixture
async def admin(anonymous: AsyncClient) -> AsyncClient:
    await sign_in(anonymous, "admin@fraudlens.dev")
    return anonymous


async def run_worker(container: Container) -> None:
    assert isinstance(container.queue, InlineQueue)
    process = ProcessAnalysis(container.uow, container.storage, container.analyzer)
    while container.queue.jobs:
        await process(container.queue.jobs.pop(0))


def assert_matches(schema: str, data: object) -> None:
    """Checks a response body against a schema of ``api/openapi.yaml``."""
    root = {"$ref": f"#/components/schemas/{schema}", "components": CONTRACT["components"]}
    Draft202012Validator(root, format_checker=Draft202012Validator.FORMAT_CHECKER).validate(data)


def assert_error(response: Any, status: int, code: str) -> None:
    assert response.status_code == status, response.text
    assert_matches("ErrorBody", response.json())
    assert response.json()["code"] == code
