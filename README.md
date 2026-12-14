# FraudLens

A research console for telephone-fraud detection: it shows analysed calls with the fraud probability of
every modality (transcript, acoustics, synthetic speech) and of the fused model, lets an analyst review a
call, and compares models. The frontend is built for the master's thesis *"Development of a Multimodal
Method for Telephone Fraud Detection Based on Speech and Text Analysis"* and is structured with
**Feature-Sliced Design** so that new screens (corpus annotation, live call analysis) are added without
touching the existing ones.

All data comes from a mock API with a synthetic corpus. The numbers on the Experiments page are
placeholders, not experimental results.

| What | Where |
|---|---|
| Architecture, diagram and project structure | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Technical report | [docs/REPORT.md](docs/REPORT.md) |
| API contract | [api/openapi.yaml](api/openapi.yaml) |
| Mock backend | [mocks/](mocks/) |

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
| Analyst | `researcher@fraudlens.dev` | Reviews calls; the Users page answers "No access" |
| Administrator | `admin@fraudlens.dev` | Also sees the Users page and changes the roles of other users |

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Development server with the mock API |
| `pnpm build` | Type check and production build into `dist/` |
| `pnpm preview` | Serve the production build |
| `pnpm check` | Type check, lint (including the architecture rules) and tests |
| `pnpm test` | Unit and integration tests |
| `pnpm lint` | ESLint |
| `pnpm gen:api` | Regenerate `src/shared/api/schema.d.ts` from `api/openapi.yaml` |

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_URL` | `/api/v1` | Base URL of the API |
| `VITE_API_MOCK` | on | Set to `false` to turn the MSW mock off and talk to a real backend |

To connect a real backend, implement [api/openapi.yaml](api/openapi.yaml) and start the app with
`VITE_API_MOCK=false VITE_API_URL=https://your-host/api/v1 pnpm dev`. No application code changes.

## What to try

- **Calls.** Filter and search the list (the filters live in the URL), open a call, read the transcript
  with the highlighted key phrases, and confirm or reject the verdict.
- **Communication between independent slices.** After a review the bell in the header gets a new
  notification and the dashboard numbers change, although the review feature imports neither of them.
- **Loading, error and rollback.** In *Settings → Mock API* raise the response delay and the share of
  failed requests. Lists show loading and error states with a retry button; a failed review is rolled
  back in the list and reported.
- **Language and theme** in Settings.

## Adding a feature

1. Describe the endpoint in `api/openapi.yaml`, run `pnpm gen:api`, and add a handler in `mocks/handlers.ts`.
2. Create the page in `src/pages/<name>/` and export it from its `index.ts`.
3. Add one lazy route in `src/app/router.tsx` and one item in the navigation of `src/app/layouts/AppLayout.tsx`.
4. Move code down to `features/` or `entities/` only when a second page needs it.

`pnpm lint` fails if a slice imports from a layer above it, from another slice of its layer, or from the
internals of another slice.
