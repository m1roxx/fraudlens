# Design and Implementation of a Modular Frontend Application Architecture

**Assignment 1 · Advanced FrontEnd**
**Project:** FraudLens, a research console for telephone-fraud detection
**Author:** Ilyas Nugmanov, MSc student, Computer Science and Engineering, Astana IT University
**Repository:** https://github.com/m1roxx/fraudlens

## 1. Introduction

The assignment asks for a modular, scalable and maintainable frontend architecture for an analytics
application. I built it around the topic of my master's thesis, *"Development of a Multimodal Method for
Telephone Fraud Detection Based on Speech and Text Analysis"*. The thesis plan ends with a prototype: an
analysis service with a programming interface and a demonstration client. FraudLens is that client. For
this reason the main requirement was not the number of screens but a core to which the later parts of the
thesis (corpus annotation, analysis of an uploaded call, a live risk score during a call) can be added
without rewriting what already exists.

The application has no real backend yet. It talks to a mock API that follows a written contract and serves
a synthetic corpus of 120 calls in Russian, Kazakh and mixed speech. The model metrics on the Experiments
page are placeholders and are marked as such in the interface.

### 1.1 Functional requirements

| Module of the assignment | What FraudLens does |
|---|---|
| Authentication and profile | Sign-in with validation, protected routes, session expiry, profile editing; two roles, analyst and administrator |
| Dashboard and analytics | Key figures, calls per day by verdict, fraud scenarios, languages |
| Project or task management | Queue of calls to review: search, filters, paging, call details, the analyst's decision |
| Data visualisation | Comparison of models by F1, ROC-AUC, EER and delay; accuracy against time to alert |
| Notifications and settings | Inbox with unread counter; theme, language, controls of the mock API |

Non-functional requirements: modules are developed independently; dependencies between them are minimal
and checked automatically; the interface is bilingual (English and Russian) from the first day; the
backend can be replaced without changing application code.

## 2. Architectural design

### 2.1 Selected architecture

The project follows Feature-Sliced Design (FSD) 2.1, a feature-based architecture with a strict dependency
rule. Code is divided three times:

- into **layers** by scope of responsibility: `app`, `pages`, `features`, `entities`, `shared`;
- inside a layer into **slices** by business meaning, for example `entities/call` or `features/review-call`;
- inside a slice into **segments** by technical purpose: `ui`, `model`, `api`, `lib`.

Three rules hold the structure together. A module imports only from layers below its own. Slices of one
layer do not import each other. A slice is imported only through its `index.ts`, its public API. From
Clean Architecture the project takes two ideas without its full set of layers: dependencies point in one
direction, towards the more stable code, and the boundary with the outside world is inverted, so the
application depends on an API contract and not on a concrete server.

The assignment uses the word "feature" for a functional module, while in FSD a feature is one user action.
One functional module is therefore several slices. Call management, for example, consists of
`entities/call`, `features/filter-calls`, `features/review-call` and `pages/calls`.

### 2.2 Architecture diagram

![Architecture diagram](architecture.png)

*Figure 1. Layers, slices and their interactions. Solid arrows are allowed imports. The panel on the right
lists how slices communicate at run time without importing each other.*

### 2.3 Responsibilities and relationships

| Layer | Responsibility | Slices |
|---|---|---|
| `app` | Entry point, store, providers, routes, layout, reactions that involve several slices | — |
| `pages` | One screen: owns its data and composes lower layers | login, dashboard, calls, experiments, notifications, users, settings |
| `features` | One user action with business value | login, logout, edit-profile, filter-calls, review-call, change-user-role, notification-inbox, switch-theme, switch-language, simulate-api |
| `entities` | A business object: requests, state, basic presentation | session, user, call, notification |
| `shared` | Code without business meaning | api, ui, lib, i18n, config |

The `widgets` layer of FSD is left out deliberately. No block of interface is reused on several pages yet,
and the FSD documentation itself discourages introducing this layer early. Analytics and experiments have
no entity either: only one page uses their data, so their endpoints live in that page until a second
consumer appears.

## 3. Implementation

### 3.1 Technology

React 19, TypeScript 6, Vite 8, Redux Toolkit 2 with RTK Query, React Router 8, Tailwind CSS 4 with
shadcn/ui, Phosphor icons, Recharts 3, React Hook Form with Zod 4, i18next, MSW 3, Vitest 5 with Testing Library, and
ESLint 10 with `eslint-plugin-boundaries`. TypeScript 7 was available but the linter and the type
generator did not support it yet, so the project uses version 6.

### 3.2 Project structure

```
api/openapi.yaml       contract between frontend and backend
mocks/                 mock backend: synthetic database and request handlers
src/app/               main.tsx, providers, router, layouts/, model/store.ts, model/listeners.ts
src/pages/<page>/      api/ (page-only endpoints), ui/, index.ts
src/features/<name>/   api/, model/, ui/, index.ts
src/entities/<name>/   api/, model/, ui/, lib/, index.ts
src/shared/            api/, ui/, lib/, i18n/, config/
```

A full description of every folder is in `docs/ARCHITECTURE.md`.

### 3.3 Independent features

Six functional modules are implemented. Three of them show independence best:

1. **Authentication.** `entities/session` holds the token and the requests; `features/login` is the form;
   the guard in `app/router.tsx` redirects anonymous users and returns them to the requested page.
   The Users page is open only to administrators: the link is hidden, the route is guarded, and the
   API answers 403 to an analyst.
2. **Call review.** `pages/calls` combines the list, the filters kept in the URL, and the details panel
   with the transcript, the score of every modality and the decision buttons.
3. **Notifications.** `entities/notification` merges server notifications with those raised inside the
   app; `features/notification-inbox` is the bell in the header.

None of these slices imports another slice of its layer. Deleting the folder `features/review-call` breaks
only the page and the listener that use it, and the compiler names both places.

### 3.4 Separation of concerns

The Container/Presenter pattern separates components that know where data comes from and components that
only draw it. `CallsPage` is a container: it reads the filters from the URL, runs the query and chooses
between the loading, error, empty and data states. `CallsTable` is a presenter: it receives rows and
reports the selected one. The same division holds between `CallDetailPanel` and `ScoreBreakdown` or
`Transcript`, and between `DashboardPage` and `KpiCard` or `TimelineChart`.

Business rules are kept out of components: the risk level of a score is computed in
`entities/call/lib/risk.ts`, the best model for a metric in `pages/experiments/lib/metrics.ts`. Data access
is confined to the `api` segments, and components never call `fetch`.

### 3.5 Shared services and reusable hooks

- `shared/api/baseApi.ts`: one HTTP client for the whole app. It adds the token and turns a 401 into the
  action `sessionExpired`.
- `shared/api/schema.d.ts`: types generated from the OpenAPI contract, so a change of the contract shows
  up as compiler errors.
- Hooks: `useDebouncedValue` (search box), `useStoredState` (settings in localStorage), `useTheme`,
  `useCallFilters` (filters in the URL), `useNotifications`, `useMarkAllRead`, `useLogout`.
- `shared/ui`: shadcn/ui components and the `LoadingState`, `ErrorState` and `EmptyState` components that
  give every screen the same request states.

### 3.6 Global state and dependency management

State is placed according to its nature. Server data lives in the RTK Query cache. Global client state,
the session token and in-app notifications, lives in two Redux slices. The theme is provided through the
Context API (`ThemeProvider` and `useTheme`). Filters, the page number and the selected call are in the
URL, which makes a filtered list shareable. Everything else is local component state.

Dependencies are supplied from outside instead of being imported directly. The store is created by a
factory, `createAppStore()`, so every test gets its own instance. The mock or a real backend is selected
by an environment variable. Slices add their endpoints to the base API with `injectEndpoints`, so the
endpoint code is loaded together with the lazy page that needs it.

## 4. Asynchronous state management

**Data retrieval.** All data comes over HTTP from an API described in `api/openapi.yaml`. Mock Service
Worker intercepts the requests in the browser and in tests with the same handlers.

**Loading, success and error.** Every query exposes its status. Pages show a spinner on the first load, an
error with a retry button, an empty state, and the previous data dimmed while a refetch is in flight. The
Settings page has controls for the delay and the failure rate of the mock API, so these states can be
shown in a live demonstration.

**Predictable updates.** Server data changes only through mutations, and the cache reacts through tags. A
review is an optimistic update: `features/review-call` patches the open call and every cached page of the
list at once, and undoes all patches if the request fails. A failed mutation invalidates nothing, so the
interface returns exactly to the server state.

**Communication between independent components.** Reviewing a call must add a notification and change the
dashboard, but the review feature may import neither. Two mechanisms solve this. First, the mutation
invalidates the cache tag `Analytics`; the dashboard provides this tag and refetches. Second, a listener
in the `app` layer reacts to the result of the mutation and dispatches `notificationAdded` of the
notification entity. Both sides know only a shared tag name or an action.

**Tests.** Fifteen tests cover this behaviour against the mock server: login and wrong password, session
expiry, the optimistic update, its rollback, the notification raised by the listener, the refusal given to
an analyst, a role change and its rollback, form validation and the risk levels.

## 5. Architectural evaluation

### 5.1 Why these patterns

FSD answers the main requirement, independent development. The place of new code is decided by two
questions: how wide is its responsibility (the layer) and which business object or action it serves (the
slice). The public API of a slice allows its internals to change freely. The dependency rule makes the
effect of a change predictable: a change in `entities/call` can affect only the layers above it, and a
change in a page affects nothing else.

The rules are enforced by ESLint. I checked this with deliberate violations: an entity importing a
feature, a feature importing another feature, a deep import past `index.ts`, and `shared` importing an
entity. All seven imports were reported as errors.

### 5.2 Scalability and maintainability issues

| Issue | Effect | Mitigation |
|---|---|---|
| Classification is a judgement call | Developers may disagree whether code is a feature or part of a page | Follow the FSD 2.1 "pages first" advice: start in the page, move down on second use |
| Some features have one consumer | `edit-profile`, `simulate-api`, `switch-theme` are used only by Settings, which FSD 2.1 would keep in the page | Kept as features to make the modules of the assignment explicit; can be folded back |
| `shared` can become a dumping ground | A change in `shared` affects everything | Only code without business meaning is accepted; domain UI stays in entities |
| The listener file grows with every cross-slice reaction | One file knows many slices | Split by scenario when it grows; it is the only place of such knowledge by design |
| Initial bundle is about 658 kB (211 kB gzipped) | Slower first load | Pages are already separate chunks of 0.5 to 24 kB; split vendor code and load charts on demand |
| One base API with shared tag names | Tags are a hidden coupling between slices | Tag names are declared and typed in one place |
| Translations in one file per language | Merge conflicts in a team | Split into namespaces per slice |
| The mock can drift from a real backend | Integration surprises | Both follow the same OpenAPI file; add contract tests when the backend exists |

### 5.3 Comparison with alternatives

| Criterion | Layer-based (`components/`, `services/`, `store/`) | Full Clean Architecture | FSD (selected) |
|---|---|---|---|
| Finding the code of a feature | Spread over all folders | One module, several inner layers | One slice |
| Dependency control | By convention | Strict | Strict, checked by the linter |
| Boilerplate | Low | High: use cases, repositories, mappers | Moderate: folders and index files |
| Parallel work | Conflicts in shared folders | Good | Good |
| Fit for this project | Fine for a prototype, erodes as it grows | Too heavy: the business logic is in the ML backend | Matches the size and the planned growth |

A layer-based structure is the fastest start, but nothing in it stops any component from importing any
service, and deleting a feature means searching every folder. Full Clean Architecture gives the strongest
isolation, but its use cases and repositories would repeat what RTK Query already does, because this
client mostly displays results computed by the analysis service.

For state management the alternative was TanStack Query with Zustand. It needs less code, but Redux
Toolkit gives one predictable store, time-travel debugging and the listener middleware used for
communication between slices, and RTK Query covers the server cache in the same toolset.

### 5.4 Technology decisions

- **React and Vite** instead of a server framework: the assignment is about a single-page application, and
  an internal research console needs no server rendering.
- **RTK Query** for server data: caching, request states, tag invalidation and optimistic updates are
  built in, and the same cache can later receive updates from a WebSocket for the live risk score.
- **A contract first.** The OpenAPI file exists before the backend. Types are generated from it and the
  mock implements it, so the backend can be written in any language.
- **MSW** instead of an in-memory stub: requests go through the real network layer, and the same handlers
  serve development and tests.
- **shadcn/ui with Tailwind**: the components are source files in the repository and can be changed freely.
- **i18next from the start**: adding translations to a finished interface is expensive; Kazakh is now one
  more file.
- **The URL as state** for filters and selection: links can be shared and the Back button works.

## 6. Conclusion

The result is a working single-page application with six functional modules built from 4 entities,
10 features and 9 pages, with enforced boundaries between them, a typed API contract, complete handling of
asynchronous states and two decoupled ways of communication between slices. The same core is ready for
the next steps of the thesis: an annotation screen, analysis of uploaded audio and a streaming risk score
are each a new page with its features, and the real analysis service replaces the mock through one
environment variable.

## References

1. Feature-Sliced Design documentation. https://fsd.how
2. Redux Toolkit and RTK Query documentation. https://redux-toolkit.js.org
3. Martin R. C. Clean Architecture: A Craftsman's Guide to Software Structure and Design. Prentice Hall, 2017.
4. Mock Service Worker documentation. https://mswjs.io
5. React documentation. https://react.dev
