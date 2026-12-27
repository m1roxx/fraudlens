# Routing and access

Who may open what, how the addresses are built, and how the asynchronous requests behind them are kept in
order. Written for Assignment 3; the report is in [`assignment-3/`](assignment-3/).

![Routes, guards and roles](routing.svg)

## Roles

| Role in the interface | Code | Role of the assignment | What it is for |
|---|---|---|---|
| Analyst | `analyst` | Regular User | Reviews the calls assigned to them and the ones they uploaded |
| Research lead | `manager` | Manager | Sees every call, decides who reviews it, compares models |
| Administrator | `admin` | Administrator | Manages accounts and roles; does not open calls |

The administrator is deliberately not a "super user": a call is personal data, and managing accounts is no
reason to listen to it.

## Permissions

| Permission | Pages | API operations | Analyst | Research lead | Administrator |
|---|---|---|:-:|:-:|:-:|
| signed in | `/dashboard`, `/notifications`, `/settings` | `getMe`, `updateMe`, `getAnalyticsSummary`, notifications | ✓ | ✓ | ✓ |
| `calls.read` | `/calls`, `/calls/:callId` | `listCalls`, `getCall`, `reviewCall`, `getCallAudio` | own | all | — |
| `calls.assign` | `/assignments`, `/assignments/:analystId` | `assignCall`, `listAnalysts` | — | ✓ | — |
| `recordings.analyse` | `/analyses` | `submitAnalysis`, `listAnalyses`, `getAnalysis` | ✓ | ✓ | — |
| `corpus.read` | `/corpus` | `getCorpus` | ✓ | ✓ | — |
| `experiments.read` | `/experiments` | `getExperiments` | — | ✓ | — |
| `users.manage` | `/users` | `listUsers`, `updateUserRole` | — | — | ✓ |

"Own" is a call that is assigned to the analyst or was uploaded by them.

### Where a rule is written and where it is enforced

| Place | What it does |
|---|---|
| `x-roles` in [`api/openapi.yaml`](../api/openapi.yaml) | The specification: the roles of every operation |
| Backend, use cases | **The enforcement.** `actor.require(...)` checks the role, `get_open_call` checks the call |
| [`permissions.ts`](../src/entities/session/model/permissions.ts) | What the interface shows to each role |
| `RequirePermission` in [`router.tsx`](../src/app/router.tsx) | Closes the nested routes; the page is not mounted and sends no requests |
| `AppLayout` | Hides the links to closed pages |

The client part is convenience: anyone can change the code that runs in their browser. The server reads the
role from the database on every request, so a change of role works at once and not when the token expires.

### Answers to an unauthorized request

| Situation | Server | Interface |
|---|---|---|
| No token, or it has expired | 401 | Sign-in page; after signing in, back to the wanted address with its query |
| The role has no access to the section | 403 | "No access"; the profile is loaded again, because the interface had an old role |
| A call of another analyst | 404, the same as for a call that does not exist | "Call not found." |

A 403 for a foreign call would confirm that the call exists.

## Navigation state

| State | Where | Behaviour |
|---|---|---|
| Filters, search text, page | Query string: `q`, `status`, `language`, `page` | Shared by `/calls` and `/assignments` through `useCallFilters`. A filter or a page adds a history entry, so Back undoes it; the search text replaces the entry |
| Open call | `/calls/:callId` | The list is the parent route, so it stays mounted. Closing the call keeps the filters |
| Queue | `/assignments/:analystId` | Going to another queue keeps the filters and drops the page number |
| Address wanted before signing in | `location.state` | Restored after signing in |

## Asynchronous requests

Server data lives in the RTK Query cache. The assignment page is written with `createAsyncThunk` and a slice
([`assignmentsSlice.ts`](../src/entities/assignment/model/assignmentsSlice.ts)), with the states `idle`,
`loading`, `succeeded` and `failed`. Both use the same `baseQuery`, so the token, a 401 and a 403 are handled
in one place.

| Danger | Defence |
|---|---|
| A request for every letter of a search | `useDebouncedCallback`: the address changes 300 ms after the last letter |
| The answer to an old query arrives after the new one | The slice keeps the `requestId` of the last request and ignores every other answer |
| A useless request keeps running | The cleanup of the effect calls `abort()` |
| Rows of one analyst under the name of another | The page is cleared when the queue changes; within a queue the old rows stay, dimmed |
| Two components ask for the same list | `condition` skips the second request |
| `condition` would also skip a repeat of an aborted request | Not used for the queue, only for the list of analysts, which is never aborted |
| The list of analysts is being loaded while a call is assigned | `fetchAnalysts({ force: true })` asks again, and the older answer is ignored |

## Tests

| File | What it proves |
|---|---|
| [`access.test.tsx`](../src/app/__tests__/access.test.tsx) | Every page with every role, the menu, sign-in and return, a closed page sends no request, a role changed during the session, nested routes, search |
| [`assignments.test.ts`](../src/app/model/__tests__/assignments.test.ts) | States of a request, late answers, abort, assigning a call, refusals |
| [`contractRoles.test.ts`](../src/app/model/__tests__/contractRoles.test.ts) | The mock: every operation with every role against `x-roles` |
| [`test_roles.py`](../backend/tests/integration/test_roles.py) | The same for the backend, on PostgreSQL |

## Known limits

- The dashboard shows totals over all calls to every role. They contain no call, but they are not limited to
  the analyst's own calls.
- The token is kept in `localStorage`, so a script injected into the page could read it.
- Recordings have no retention period.
