# Architecture

FraudLens follows [Feature-Sliced Design](https://fsd.how) (FSD) 2.1. The code is split into **layers**;
every layer except `app` and `shared` is split into **slices** by business meaning; a slice is split into
**segments** by technical purpose (`ui`, `model`, `api`, `lib`).

![Architecture diagram](architecture.svg)

## The three rules

| Rule | Meaning | Enforced by |
|---|---|---|
| Layers | A module imports only from layers below it: `app → pages → features → entities → shared` | `boundaries/dependencies` |
| Slices | Slices of one layer do not import each other | `boundaries/dependencies` |
| Public API | A slice is imported only through its `index.ts` | `no-restricted-imports` |

All three are ESLint errors (`pnpm lint`), so the structure cannot erode silently.

## Layers

| Layer | Responsibility | Slices in this project |
|---|---|---|
| `app` | Starts the app and connects everything: store, providers, routes, layout, reactions that involve several slices | — (segments: `model`, `layouts`) |
| `pages` | One screen each. Owns the data of the screen and composes features and entities | `login`, `dashboard`, `calls`, `call-detail`, `assignments`, `analyses`, `corpus`, `experiments`, `notifications`, `users`, `settings`, `forbidden`, `not-found` |
| `features` | A user action with business value | `login`, `logout`, `edit-profile`, `filter-calls`, `review-call`, `assign-call`, `upload-recording`, `change-user-role`, `notification-inbox`, `switch-theme`, `switch-language`, `simulate-api` |
| `entities` | A business object: its requests, state and basic presentation | `session`, `user`, `call`, `assignment`, `analysis`, `notification` |
| `shared` | Reusable code without business meaning | — (segments: `api`, `ui`, `lib`, `i18n`, `config`) |

The `widgets` layer of FSD is not used: no block of UI is reused across pages yet, and FSD itself advises
against introducing it early.

### Mapping to the assignment's modules

The assignment calls a functional module a "feature"; in FSD a feature is a single user action. The
functional modules map to slices like this:

| Functional module | Slices |
|---|---|
| Authentication, profile and roles | `entities/session`, `entities/user`, `features/login`, `features/logout`, `features/edit-profile`, `features/change-user-role`, `pages/login`, `pages/users`, `pages/forbidden` |
| Dashboard and analytics | `pages/dashboard` |
| Call (task) management | `entities/call`, `features/filter-calls`, `features/review-call`, `pages/calls`, `pages/call-detail` |
| Assignment of calls to analysts | `entities/assignment`, `features/assign-call`, `pages/assignments` |
| Analysis of an uploaded recording | `entities/analysis`, `features/upload-recording`, `pages/analyses` |
| Data visualisation | `pages/experiments`, charts of `pages/dashboard` |
| Notifications | `entities/notification`, `features/notification-inbox`, `pages/notifications` |
| User settings | `features/switch-theme`, `features/switch-language`, `features/simulate-api`, `pages/settings` |

## Project structure

```
api/openapi.yaml            the contract between frontend and backend
mocks/                      mock backend (MSW): synthetic database and request handlers
backend/                    the real backend (FastAPI): see backend/README.md for its architecture
src/
  app/
    main.tsx                entry point: starts the mock, creates the store, renders
    App.tsx, providers.tsx  store provider, theme context, toasts
    router.tsx              nested lazy routes, the auth guard and the permission guard
    layouts/AppLayout.tsx   navigation, header, page outlet
    model/store.ts          store factory; state is reset when the session ends
    model/listeners.ts      reactions that connect independent slices
  pages/<page>/
    api/                    endpoints only this page needs (dashboard, experiments)
    ui/                     the page container and its presentational parts
    index.ts                public API: the page as the default export
  features/<feature>/
    api/ model/ ui/         mutation, hooks, components of one user action
    index.ts
  entities/<entity>/
    api/ model/ ui/ lib/    queries, slice, selectors, presentational components
    index.ts
  shared/
    api/                    RTK Query base API, generated types, token storage, error messages
    ui/                     shadcn/ui components and request-state components
    lib/                    theme context, hooks, formatting, typed dispatch
    i18n/                   i18next setup and the English and Russian texts
    config/                 environment, routes, mock settings
```

## Patterns

### Container and presenter

Components that know where data comes from are separated from components that only draw it.

- **Containers** call hooks, read the store and the URL, and decide what to show:
  `CallsPage`, `DashboardPage`, `CallDetailPanel`, `NotificationBell`, `LoginForm`.
- **Presenters** receive props and render: `CallsTable`, `KpiCard`, `TimelineChart`, `RiskBadge`,
  `ScoreBreakdown`, `Transcript`, `NotificationItem`, everything in `shared/ui`.

A presenter can be tested and reused without a store or a network.

### State management

| Kind of state | Where it lives | Example |
|---|---|---|
| Server data | RTK Query cache | calls, the open call, analytics, notifications |
| Server data of the assignment page | Redux slice with `createAsyncThunk` | queues, workload of the analysts |
| Global client state | Redux slices | session token, in-app notifications |
| Cross-cutting UI state | Context API | theme (`shared/lib/theme.tsx`) |
| Shareable UI state | URL | filters, page number, selected call |
| Local UI state | `useState` | chosen metric, text of the search box |

Every slice adds its endpoints to one base API with `injectEndpoints`, so the code of an endpoint is
downloaded together with the lazy page that uses it.

### Asynchronous state

- Every request exposes `isLoading`, `isFetching`, `error` and `data`. Screens render a loading state, an
  error state with a retry button, an empty state, and keep showing previous data (dimmed) while a
  refetch is in flight.
- **Predictable updates.** The only way to change server data is a mutation; the cache is updated through
  tags (`Call`, `Analytics`, `Notification`, `Me`).
- **Thunks.** The assignment page uses `createAsyncThunk` with explicit states, cancellation and protection from
  late answers: see [ROUTING_AND_ACCESS.md](ROUTING_AND_ACCESS.md#asynchronous-requests). The thunks share the
  base query with RTK Query, and `app/model/listeners.ts` keeps the two in step after an assignment.
- **Optimistic update with rollback.** `features/review-call` patches the open call and every cached page
  of the list at once and undoes the patches if the request fails.
- **Session expiry.** A 401 on a stored token clears it and dispatches `sessionExpired`; the state is reset.
- **Refused role.** A 403 dispatches `accessDenied`; the profile is loaded again and the guards follow the new role.

### Communication between independent slices

Slices of one layer cannot import each other, so they communicate in two decoupled ways:

1. **Cache tags.** `review-call` invalidates the tag `Analytics`. The dashboard, which provides this tag,
   refetches. Neither knows about the other; both know only the tag declared in `shared/api`.
2. **Listener middleware in `app`.** `review-call` only performs the mutation.
   `app/model/listeners.ts` listens for its result and adds a notification through `entities/notification`.
   The `app` layer is the only one allowed to see both.

### Dependency management

- **Inversion at the API boundary.** The app depends on the contract (`api/openapi.yaml` and the types
  generated from it), not on a backend. MSW or a real server is chosen by an environment variable.
- **Store factory.** `createAppStore()` gives every test its own store.
- **Context** provides the theme; providers are composed in one place (`app/providers.tsx`).
- `shared` code that needs to notify upper layers does it with an action (`sessionExpired`), never an import.

## Extension points for the thesis

| Planned capability | Where it goes | Core changes |
|---|---|---|
| Corpus annotation (labels, key-phrase timestamps) | `pages/annotation`, `features/annotate-call`, reuse `entities/call` | none |
| Analysis of an uploaded or recorded call | `pages/analysis`, `features/upload-call` | none |
| Live risk score during a call (WebSocket) | streaming update of the RTK Query cache in `entities/call` | none |
| Real backend | `docker compose up --build`, then `VITE_API_MOCK=false pnpm dev` | none |
| Kazakh interface | `shared/i18n/locales/kk.json` and one entry in `LANGUAGES` | none |
