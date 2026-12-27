# FraudLens

A research console for telephone-fraud detection: it shows analysed calls with the fraud risk of every
modality (transcript, acoustics, synthetic speech) and the final one, lets an analyst review a call, and
compares models. The frontend is built for the master's thesis *"Development of a Multimodal
Method for Telephone Fraud Detection Based on Speech and Text Analysis"* and is structured with
**Feature-Sliced Design** so that new screens (corpus annotation, live call analysis) are added without
touching the existing ones.

By default the frontend runs on a mock API in the browser. The repository also has the real backend in
[`backend/`](backend/) (FastAPI, PostgreSQL, Redis, a worker). In both, the corpus is synthetic and the
numbers on the Experiments page are placeholders, not experimental results. The analyser of uploaded
recordings is a stub by default. The backend can also recognise the speech and estimate the risk from the
transcript; there is no acoustic model and no detector of synthetic speech yet, and the text model is a demo
trained on synthetic dialogues.

| What | Where |
|---|---|
| Architecture, diagram and project structure | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Technical report | [docs/REPORT.md](docs/REPORT.md) |
| API contract | [api/openapi.yaml](api/openapi.yaml) |
| Mock backend | [mocks/](mocks/) |
| Backend: how to run it and its architecture | [backend/README.md](backend/README.md) |
| Speech recognition and text risk: method, limits, speed | [docs/SPEECH_PIPELINE.md](docs/SPEECH_PIPELINE.md) |
| Performance of the Corpus page, before and after (Assignment 2) | [docs/PERFORMANCE.md](docs/PERFORMANCE.md) |
| Routes, roles and permissions, asynchronous requests (Assignment 3) | [docs/ROUTING_AND_ACCESS.md](docs/ROUTING_AND_ACCESS.md) |
| Text corpus of the Corpus page | [data/](data/README.md) |

## Stack

React 19 · TypeScript 6 · Vite 8 · Redux Toolkit 2 with RTK Query · React Router 8 · Tailwind CSS 4 with
shadcn/ui · Phosphor icons · Recharts 3 · React Hook Form with Zod 4 · i18next (English, Russian) · MSW 3 · Vitest 5 with
Testing Library · ESLint 10 with `eslint-plugin-boundaries`.

## Run

Requires Node.js 22.12 or newer (a requirement of Vite 8) and pnpm. Developed with Node.js 26 and pnpm 12.

```bash
pnpm install
```

```bash
pnpm dev
```

Open http://localhost:5173. The mock API has a demo account for each role; choose one on the login
page and press **Sign in**.

| Role | Account | What is different |
|---|---|---|
| Analyst | `researcher@fraudlens.dev` | Sees and reviews only the calls assigned to them and the ones they uploaded |
| Research lead | `manager@fraudlens.dev` | Sees every call, assigns calls to analysts, sees the experiments |
| Administrator | `admin@fraudlens.dev` | Changes the roles of other users; does not open calls |

What each role may do is specified in [docs/ROUTING_AND_ACCESS.md](docs/ROUTING_AND_ACCESS.md).

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Development server with the mock API |
| `pnpm build` | Type check and production build into `dist/` |
| `pnpm preview` | Serve the production build |
| `pnpm check` | Type check, lint (including the architecture rules) and tests |
| `pnpm test` | Unit and integration tests |
| `pnpm lint` | ESLint |
| `pnpm perf <ref>...` | Build and measure versions of the app, see [docs/PERFORMANCE.md](docs/PERFORMANCE.md) |
| `pnpm gen:api` | Regenerate `src/shared/api/schema.d.ts` from `api/openapi.yaml` |

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_URL` | `/api/v1` | Base URL of the API |
| `VITE_API_MOCK` | on | Set to `false` to turn the MSW mock off and talk to a real backend |

To use the backend of this repository instead of the mock:

```bash
docker compose up --build
```

```bash
VITE_API_MOCK=false pnpm dev
```

The dev server proxies `/api` to `http://localhost:8000` (`VITE_API_PROXY` changes the target). Without the
mock the login form is not pre-filled: sign in with one of the demo accounts above and the password
`demo1234`. See [backend/README.md](backend/README.md).

## What to try

- **Calls.** Filter and search the list (the filters live in the URL), open a call, read the transcript
  with the highlighted key phrases, and confirm or reject the verdict.
- **Roles.** As the research lead open *Assignment*, give a call to an analyst, and look at the queue of that
  analyst. Then sign in as the analyst: the menu is shorter, the address `/assignments` answers "No access",
  and a call of somebody else is "not found".
- **Communication between independent slices.** After a review the bell in the header gets a new
  notification and the dashboard numbers change, although the review feature imports neither of them.
- **Loading, error and rollback.** In *Settings → Mock API* raise the response delay and the share of
  failed requests. Lists show loading and error states with a retry button; a failed review is rolled
  back in the list and reported.
- **Audio analysis.** On the *Analysis* page upload a recording (wav, mp3, ogg, opus, flac, m4a, webm). The
  job is polled while it runs; when it is done the page links to the new call, and the calls list, the
  dashboard and the inbox refresh. The analyser is a placeholder in the mock and, by default, in the backend,
  and the page says so. The call `C-1120` of the mock shows how a call looks when only its text is analysed.
- **Recording and transcript.** A call that came from an upload has a player above its transcript. Click the
  time of a phrase to listen from it; the phrase being played is outlined. Calls of the synthetic corpus
  have no recording.
- **Language and theme** in Settings.

## Adding a feature

1. Describe the endpoint in `api/openapi.yaml`, run `pnpm gen:api`, and add a handler in `mocks/handlers.ts`.
2. Create the page in `src/pages/<name>/` and export it from its `index.ts`.
3. Add one lazy route in `src/app/router.tsx` and one item in the navigation of `src/app/layouts/AppLayout.tsx`.
   If not every role may open it, add a permission in `src/entities/session/model/permissions.ts`, put the route
   under `RequirePermission`, and list the roles in `x-roles` of the contract.
4. Move code down to `features/` or `entities/` only when a second page needs it.

`pnpm lint` fails if a slice imports from a layer above it, from another slice of its layer, or from the
internals of another slice.
