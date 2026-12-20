# FraudLens API

The backend of FraudLens: a FastAPI service that implements [`api/openapi.yaml`](../api/openapi.yaml),
with PostgreSQL for data, Redis for the job queue and a separate worker that analyses uploaded recordings.

> **The analyser is a stub.** `FRAUDLENS_ANALYZER=stub` does not listen to the recording: it returns a
> scripted synthetic call chosen by the hash of the file. The corpus created by the seed is synthetic too,
> and the Experiments numbers are placeholders. Nothing here is a result of the thesis yet.

## Run

With Docker, from the repository root:

```bash
docker compose up --build
```

This starts PostgreSQL, Redis, the API on http://localhost:8000 and the worker; the migrations are applied
and an empty database gets the demo accounts (`researcher@fraudlens.dev` and `admin@fraudlens.dev`,
password `demo1234`) and 120 synthetic calls. Then start the frontend against it:

```bash
VITE_API_MOCK=false pnpm dev
```

The Vite dev server proxies `/api` to `http://localhost:8000` (change it with `VITE_API_PROXY`).
Interactive API documentation: http://localhost:8000/api/v1/docs.

Without Docker you need Python 3.13, [uv](https://docs.astral.sh/uv/), PostgreSQL 16 and Redis 7:

```bash
cd backend
cp .env.example .env                                  # adjust the URLs if needed
uv sync
uv run alembic upgrade head
uv run python -m fraudlens.bootstrap.seed
uv run uvicorn fraudlens.bootstrap.asgi:app --reload  # the API
uv run arq fraudlens.bootstrap.worker.WorkerSettings  # the worker, in a second terminal
```

## Checks

| Command | What it does |
|---|---|
| `uv run pytest` | Unit tests (no services needed) and API tests on PostgreSQL |
| `uv run lint-imports` | The architecture rules below |
| `uv run mypy src` | Strict type check |
| `uv run ruff check . && uv run ruff format --check .` | Lint and formatting |

The API tests use the database from `FRAUDLENS_TEST_DATABASE_URL` (default
`postgresql+asyncpg://fraudlens:fraudlens@localhost:5432/fraudlens_test`) and **drop its tables**; they are
skipped when it is not reachable. They validate every response against `api/openapi.yaml` and check that
the API has exactly the operations of the contract.

## Architecture

Clean Architecture inside feature modules. A module is one area of the product and has the same four
layers; dependencies point inwards only.

```
src/fraudlens/
  shared/                 the core every module builds on
    domain/               errors, Actor and Role, Event and Aggregate
    application/          UnitOfWork, EventBus, ports shared by modules (Authenticator, AudioStorage)
    infrastructure/       settings, SQLAlchemy unit of work, file storage
    api/                  error format, current user, base schema
  modules/
    identity/             login, profile, users and roles
    calls/                the corpus: list, detail, review, recording
    analyses/             upload, job, worker use case, the Analyzer port and its stub
    notifications/        the inbox; reacts to events of the other modules
    analytics/            dashboard aggregates (a read model)
    experiments/          model comparison report
    corpus/               the text corpus with the risk after every utterance (read-only file)
      domain/             entities, rules and ports - plain Python
      application/        use cases and event handlers
      infrastructure/     tables, SQL repositories, adapters
      api/                router and request/response schemas
      events.py           what the module publishes
  bootstrap/              composition root: container, FastAPI app, worker, seed
```

| Rule | Enforced by `lint-imports` |
|---|---|
| `bootstrap` -> `modules` -> `shared`, never the other way | layers contract |
| Inside a module `api` and `infrastructure` -> `application` -> `domain` | layers contract |
| A module imports another module only through its `events.py` | independence contract |
| `domain` and `application` import no framework (SQLAlchemy, FastAPI, Pydantic, arq, ...) | forbidden contract |

**Entities and persistence.** Entities are plain dataclasses. A use case opens a unit of work and asks it
for a repository by port: `uow.repo(CallRepository)`. The SQL implementation and the table live in
`infrastructure` and are registered in `bootstrap/container.py`, so the unit of work knows no module. The
same use cases run in the unit tests on the in-memory repositories of `tests/fakes.py`.

**Events.** Entities record events while they change; `uow.commit()` delivers them to the subscribed
handlers and only then commits, so a reaction is saved in the same transaction or not at all. The upload
flow is three modules that never import each other's code:

```
worker: ProcessAnalysis -> Analysis.complete()      publishes AnalysisCompleted
  calls:         register_analysed_call             creates the Call, publishes CallRegistered
  analyses:      attach_call                        stores the call id in the job
  notifications: notify_analysis_finished           tells the user
```

**Background work.** `POST /analyses` stores the file and a `queued` job, then enqueues it in Redis. The
arq worker runs `ProcessAnalysis`. Every minute, and at start, the worker re-queues unfinished jobs, so an
upload made while Redis was down or a job lost in a crash is still processed.

### Add a feature

1. Describe the endpoint in `api/openapi.yaml` (and `pnpm gen:api` for the frontend).
2. Create `modules/<name>/` with the layers it needs; start from the entity and the use case.
3. Register its repositories and event handlers in `bootstrap/container.py`, mount its router in
   `bootstrap/app.py`, import its tables in `bootstrap/tables.py`, add the module to the two lists in
   `[tool.importlinter]`.
4. `uv run alembic revision --autogenerate -m "..."` if it has tables.

To react to something another module does, subscribe to its event; the publishing module is not changed.

### Plug in the real models

Implement the `Analyzer` port (`modules/analyses/domain/ports.py`): one method that takes the path of a
recording and returns an `AnalysisResult` (four scores, language, scenario, transcript, detection delay).
Put the class in `modules/analyses/infrastructure/`, add it to `ANALYZERS` in `bootstrap/container.py`
and select it with `FRAUDLENS_ANALYZER`. Nothing else changes; heavy dependencies and a GPU are needed
only in the worker container.

Real experiment results replace the placeholders through `FRAUDLENS_EXPERIMENTS_FILE`: a JSON file in the
shape of the `ExperimentsReport` schema.

## Configuration

Environment variables (or `backend/.env`); see [`.env.example`](.env.example).

| Variable | Default | Meaning |
|---|---|---|
| `FRAUDLENS_DATABASE_URL` | local PostgreSQL | SQLAlchemy URL with the `asyncpg` driver |
| `FRAUDLENS_REDIS_URL` | `redis://localhost:6379/0` | The job queue |
| `FRAUDLENS_SECRET_KEY` | random at start | Signs the access tokens; set it, or sessions end on restart |
| `FRAUDLENS_TOKEN_TTL_MINUTES` | `720` | Lifetime of an access token |
| `FRAUDLENS_STORAGE_DIR` | `var/audio` | Where uploaded recordings are kept (shared by the API and the worker) |
| `FRAUDLENS_MAX_UPLOAD_MB` | `50` | Upload limit |
| `FRAUDLENS_ANALYZER` | `stub` | Which analyser the worker uses |
| `FRAUDLENS_EXPERIMENTS_FILE` | none | JSON with real experiment results |
| `FRAUDLENS_CORPUS_FILE` | none | JSON of the Corpus page, [`data/corpus.json`](../data/README.md); without it the page is empty |
| `FRAUDLENS_CORS_ORIGINS` | `[]` | Origins allowed to call the API from a browser |

## Known limits

- Uploaded recordings are kept without a retention period and every signed-in user can read every call.
  Decide both before working with real recordings, which contain personal data.
- Access tokens cannot be revoked before they expire; there is no refresh token and no rate limit on login.
- Users are created by the seed only; there is no registration or password change.
