import { delay, http, HttpResponse, type HttpHandler } from 'msw';

import type {
  AnalysisJob,
  AnalystWorkload,
  AnalyticsSummary,
  AssignmentRequest,
  CallDetail,
  CallLanguage,
  CallPage,
  CallSummary,
  ErrorBody,
  ExperimentsReport,
  LoginRequest,
  LoginResponse,
  ReviewRequest,
  ReviewStatus,
  Role,
  Scenario,
  User,
  UserRoleUpdate,
  UserUpdate,
} from '@/shared/api';
import { readMockSettings } from '@/shared/config';

import { createDb, TIMELINE_DAYS, type MockDb, type StoredAnalysis, type StoredCall, type StoredUser } from './db';

/** Matches the API on any origin, so the same handlers serve the browser and the tests. */
const api = (path: string) => `*/api/v1${path}`;

const TOKEN_PREFIX = 'mock.';

// The handlers return plain `Response`s: a typed one would tie every handler to a single body type.
const json = (body: unknown, status = 200): Response => HttpResponse.json(body as never, { status });

const error = (status: number, code: string, detail: string) => json({ code, detail } satisfies ErrorBody, status);

/**
 * Applies the latency and failure rate chosen on the Settings page.
 * Returns an error response when this request should fail.
 */
async function simulateNetwork() {
  const { latencyMs, failureRate } = readMockSettings();
  if (latencyMs > 0) await delay(latencyMs);
  if (Math.random() < failureRate) {
    return error(503, 'simulated_failure', 'The service is temporarily unavailable (simulated).');
  }
  return null;
}

const toUser = ({ password: _password, ...user }: StoredUser): User => user;

const toSummary = ({
  transcript: _t,
  reviewedBy: _r,
  hasRecording: _h,
  groundTruth: _g,
  recording: _a,
  uploadedBy: _u,
  ...summary
}: StoredCall): CallSummary => summary;

const toJob = ({ requestedBy: _r, readyAt: _t, file: _f, ...job }: StoredAnalysis): AnalysisJob => job;

/** How long the mock "analyses" a recording. */
export const MOCK_ANALYSIS_MS = 2500;

const AUDIO_FILE = /\.(wav|mp3|ogg|opus|flac|m4a|webm)$/i;

const toDetail = ({ groundTruth: _g, recording: _a, uploadedBy: _u, ...detail }: StoredCall): CallDetail => detail;

/** Managers open every call, an analyst only the assigned and the uploaded ones. The backend has the same rule. */
const isOpenTo = (call: StoredCall, user: StoredUser) =>
  user.role === 'manager' || (user.role === 'analyst' && (call.assignee?.id === user.id || call.uploadedBy === user.id));

function buildSummary(db: MockDb, now: number): AnalyticsSummary {
  const { calls } = db;
  const alerts = calls.filter((call) => call.detectionDelaySec !== null);

  const days = Array.from({ length: TIMELINE_DAYS }, (_, index) => {
    const date = new Date(now - (TIMELINE_DAYS - 1 - index) * 24 * 60 * 60 * 1000);
    return { date: date.toISOString().slice(0, 10), fraud: 0, legit: 0 };
  });
  const byDate = new Map(days.map((day) => [day.date, day]));
  const scenarios = new Map<Scenario, number>();
  const languages = new Map<CallLanguage, number>();

  for (const call of calls) {
    const day = byDate.get(call.startedAt.slice(0, 10));
    if (day) day[call.predicted] += 1;
    if (call.scenario && call.scenario !== 'none') scenarios.set(call.scenario, (scenarios.get(call.scenario) ?? 0) + 1);
    languages.set(call.language, (languages.get(call.language) ?? 0) + 1);
  }

  return {
    totalCalls: calls.length,
    fraudDetected: calls.filter((call) => call.predicted === 'fraud').length,
    pendingReview: calls.filter((call) => call.reviewStatus === 'pending').length,
    reviewed: calls.filter((call) => call.reviewStatus !== 'pending').length,
    avgDetectionDelaySec:
      alerts.length === 0
        ? 0
        : Math.round((alerts.reduce((sum, call) => sum + (call.detectionDelaySec ?? 0), 0) / alerts.length) * 10) / 10,
    timeline: days,
    scenarios: [...scenarios].map(([scenario, count]) => ({ scenario, count })).sort((a, b) => b.count - a.count),
    languages: [...languages].map(([language, count]) => ({ language, count })).sort((a, b) => b.count - a.count),
  };
}

/** Placeholder numbers for the UI. They are not experimental results. */
const EXPERIMENTS: ExperimentsReport = {
  synthetic: true,
  models: [
    { id: 'text_only', f1: 0.87, rocAuc: 0.93, eer: 0.13, delaySec: 21 },
    { id: 'audio_only', f1: 0.79, rocAuc: 0.86, eer: 0.21, delaySec: 17 },
    { id: 'early_fusion', f1: 0.89, rocAuc: 0.94, eer: 0.115, delaySec: 19 },
    { id: 'late_fusion', f1: 0.905, rocAuc: 0.952, eer: 0.1, delaySec: 18 },
    {
      id: 'attention_fusion',
      f1: 0.931,
      rocAuc: 0.971,
      eer: 0.074,
      delaySec: 14,
    },
  ],
  streaming: [
    { windowSec: 5, f1: 0.78, delaySec: 7 },
    { windowSec: 10, f1: 0.86, delaySec: 11 },
    { windowSec: 15, f1: 0.905, delaySec: 14 },
    { windowSec: 20, f1: 0.925, delaySec: 19 },
    { windowSec: 30, f1: 0.935, delaySec: 27 },
  ],
};

export function createHandlers(db: MockDb = createDb()): HttpHandler[] {
  const authenticate = (request: Request): StoredUser | null => {
    const header = request.headers.get('Authorization') ?? '';
    const token = header.replace(/^Bearer\s+/i, '');
    if (!token.startsWith(TOKEN_PREFIX)) return null;
    return db.users.find((user) => user.id === token.slice(TOKEN_PREFIX.length)) ?? null;
  };
  /** Moves a job along with time: queued -> processing -> done, with the notification the backend sends. */
  const settle = (job: StoredAnalysis): StoredAnalysis => {
    if (job.status === 'done' || job.status === 'failed') return job;
    if (Date.now() < job.readyAt) {
      job.status = 'processing';
      return job;
    }
    const call = db.calls[(db.analyses.length - 1) % db.calls.length];
    job.status = 'done';
    job.finishedAt = new Date().toISOString();
    job.callId = call?.id ?? null;
    if (call) {
      // The uploaded file becomes the recording of that call, so the player has something to play.
      call.recording = job.file;
      call.hasRecording = true;
      call.uploadedBy = job.requestedBy;
    }
    db.notifications.unshift({
      id: `n-a-${job.id}`,
      kind: call?.predicted === 'fraud' ? 'warning' : 'success',
      title: 'Analysis finished',
      body: `Call ${job.callId}: ${call?.predicted === 'fraud' ? 'fraud suspected' : 'no fraud detected'}.`,
      createdAt: job.finishedAt,
      read: false,
      userId: job.requestedBy,
    });
    return job;
  };
  const unauthorized = () => error(401, 'unauthorized', 'Sign in to continue.');
  const forbidden = () => error(403, 'forbidden', 'Your role does not allow this.');
  const callNotFound = () => error(404, 'not_found', 'Call not found.');

  /** The checks every request starts with: the token, the role and the simulated network. */
  const enter = async (request: Request, roles: Role[]): Promise<StoredUser | Response> => {
    const user = authenticate(request);
    if (!user) return unauthorized();
    if (!roles.includes(user.role)) return forbidden();
    return (await simulateNetwork()) ?? user;
  };
  /** A call of someone else looks the same as a missing one. */
  const openCall = (id: unknown, user: StoredUser) => db.calls.find((call) => call.id === id && isOpenTo(call, user));
  const inbox = (user: StoredUser) => db.notifications.filter(({ userId }) => !userId || userId === user.id);
  const analysts = () => db.users.filter((user) => user.role === 'analyst');

  return [
    http.post(api('/auth/login'), async ({ request }) => {
      const { latencyMs } = readMockSettings();
      if (latencyMs > 0) await delay(latencyMs);
      const body = (await request.json()) as LoginRequest;
      const user = db.users.find(
        (candidate) => candidate.email === body.email.trim().toLowerCase() && candidate.password === body.password,
      );
      if (!user) return error(401, 'invalid_credentials', 'Wrong email or password.');
      return json({
        token: `${TOKEN_PREFIX}${user.id}`,
        user: toUser(user),
      } satisfies LoginResponse);
    }),

    http.get(api('/users/me'), ({ request }) => {
      const user = authenticate(request);
      return user ? json(toUser(user)) : unauthorized();
    }),

    http.patch(api('/users/me'), async ({ request }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      const failure = await simulateNetwork();
      if (failure) return failure;
      const body = (await request.json()) as UserUpdate;
      if (body.name !== undefined) user.name = body.name;
      if (body.organization !== undefined) user.organization = body.organization;
      return json(toUser(user));
    }),

    http.get(api('/users'), async ({ request }) => {
      const user = await enter(request, ['admin']);
      if (user instanceof Response) return user;
      return json(db.users.map(toUser));
    }),

    http.patch(api('/users/:userId'), async ({ request, params }) => {
      const user = await enter(request, ['admin']);
      if (user instanceof Response) return user;
      const target = db.users.find((candidate) => candidate.id === params.userId);
      if (!target) return error(404, 'not_found', 'No such user.');
      if (target.id === user.id) return error(409, 'own_role', 'You cannot change your own role.');
      target.role = ((await request.json()) as UserRoleUpdate).role;
      return json(toUser(target));
    }),

    http.get(api('/calls'), async ({ request }) => {
      const user = await enter(request, ['analyst', 'manager']);
      if (user instanceof Response) return user;

      const params = new URL(request.url).searchParams;
      const status = params.get('status') as ReviewStatus | null;
      const language = params.get('language') as CallLanguage | null;
      const assignee = params.get('assignee');
      const q = (params.get('q') ?? '').trim().toLowerCase();
      const page = Math.max(1, Number(params.get('page') ?? 1));
      const pageSize = Math.min(100, Math.max(1, Number(params.get('pageSize') ?? 10)));

      const filtered = db.calls.filter(
        (call) =>
          isOpenTo(call, user) &&
          (!assignee || (assignee === 'none' ? call.assignee === null : call.assignee?.id === assignee)) &&
          (!status || call.reviewStatus === status) &&
          (!language || call.language === language) &&
          (!q ||
            call.id.toLowerCase().includes(q) ||
            call.transcript.some((segment) => segment.text.toLowerCase().includes(q))),
      );
      return json({
        items: filtered.slice((page - 1) * pageSize, page * pageSize).map(toSummary),
        total: filtered.length,
        page,
        pageSize,
      } satisfies CallPage);
    }),

    http.get(api('/calls/:callId'), async ({ request, params }) => {
      const user = await enter(request, ['analyst', 'manager']);
      if (user instanceof Response) return user;
      const call = openCall(params.callId, user);
      return call ? json(toDetail(call)) : callNotFound();
    }),

    http.post(api('/calls/:callId/review'), async ({ request, params }) => {
      const user = await enter(request, ['analyst', 'manager']);
      if (user instanceof Response) return user;
      const call = openCall(params.callId, user);
      if (!call) return callNotFound();
      const body = (await request.json()) as ReviewRequest;
      call.reviewStatus = body.label === 'fraud' ? 'confirmed_fraud' : 'confirmed_legit';
      call.reviewedBy = user.name;
      return json(toDetail(call));
    }),

    http.put(api('/calls/:callId/assignment'), async ({ request, params }) => {
      const user = await enter(request, ['manager']);
      if (user instanceof Response) return user;
      const call = openCall(params.callId, user);
      if (!call) return callNotFound();
      const { assigneeId } = (await request.json()) as AssignmentRequest;
      const analyst = analysts().find((candidate) => candidate.id === assigneeId);
      if (assigneeId !== null && !analyst) {
        return error(422, 'not_an_analyst', 'A call can be assigned to an analyst only.');
      }
      if (analyst && call.assignee?.id !== analyst.id) {
        db.notifications.unshift({
          id: `n-c-${db.notifications.length + 1}`,
          kind: 'info',
          title: 'A call to review',
          body: `${user.name} assigned call ${call.id} to you.`,
          createdAt: new Date().toISOString(),
          read: false,
          userId: analyst.id,
        });
      }
      call.assignee = analyst ? { id: analyst.id, name: analyst.name } : null;
      return json(toSummary(call));
    }),

    http.get(api('/analysts'), async ({ request }) => {
      const user = await enter(request, ['manager']);
      if (user instanceof Response) return user;
      return json(
        analysts()
          .map(({ id, name }): AnalystWorkload => {
            const assigned = db.calls.filter((call) => call.assignee?.id === id);
            const pending = assigned.filter((call) => call.reviewStatus === 'pending').length;
            return { id, name, pending, total: assigned.length };
          })
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
    }),

    // Only the calls an upload was attached to have a recording; the synthetic corpus has none.
    http.get(api('/calls/:callId/audio'), async ({ request, params }) => {
      const user = await enter(request, ['analyst', 'manager']);
      if (user instanceof Response) return user;
      const call = openCall(params.callId, user);
      if (!call) return callNotFound();
      if (!call.recording) return error(404, 'no_recording', 'This call has no recording.');
      return new HttpResponse(call.recording, {
        headers: { 'Content-Type': call.recording.type || 'application/octet-stream' },
      });
    }),

    // The mock analyses nothing: after a short wait the job points to a call that already exists.
    http.post(api('/analyses'), async ({ request }) => {
      const user = await enter(request, ['analyst', 'manager']);
      if (user instanceof Response) return user;
      const file = (await request.formData()).get('file');
      // Not `instanceof File`: in the tests the file comes from Node's fetch, whose File is another class.
      if (file === null || typeof file === 'string') return error(422, 'validation_error', 'file: Field required');
      if (!AUDIO_FILE.test(file.name)) return error(415, 'unsupported_media', 'Unsupported audio format.');
      const job: StoredAnalysis = {
        id: `a-${db.analyses.length + 1}`,
        fileName: file.name,
        status: 'queued',
        analyzer: 'stub',
        createdAt: new Date().toISOString(),
        finishedAt: null,
        callId: null,
        error: null,
        requestedBy: user.id,
        readyAt: Date.now() + MOCK_ANALYSIS_MS,
        file,
      };
      db.analyses.unshift(job);
      return json(toJob(job), 202);
    }),

    http.get(api('/analyses'), ({ request }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      if (user.role === 'admin') return forbidden();
      return json(
        db.analyses
          .filter((job) => job.requestedBy === user.id)
          .map(settle)
          .map(toJob),
      );
    }),

    http.get(api('/analyses/:analysisId'), ({ request, params }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      if (user.role === 'admin') return forbidden();
      const job = db.analyses.find(
        (candidate) =>
          candidate.id === params.analysisId && (candidate.requestedBy === user.id || user.role === 'manager'),
      );
      return job ? json(toJob(settle(job))) : error(404, 'not_found', 'Analysis not found.');
    }),

    http.get(api('/analytics/summary'), async ({ request }) => {
      if (!authenticate(request)) return unauthorized();
      const failure = await simulateNetwork();
      if (failure) return failure;
      return json(buildSummary(db, Date.now()));
    }),

    // The file is large, so it is a separate chunk that is loaded with the first request.
    http.get(api('/corpus'), async ({ request }) => {
      const user = await enter(request, ['analyst', 'manager']);
      if (user instanceof Response) return user;
      const { default: body } = await import('../data/corpus.json?raw');
      return new HttpResponse(body, { headers: { 'Content-Type': 'application/json' } });
    }),

    http.get(api('/experiments'), async ({ request }) => {
      const user = await enter(request, ['manager']);
      if (user instanceof Response) return user;
      return json(EXPERIMENTS);
    }),

    http.get(api('/notifications'), ({ request }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      return json(inbox(user).map(({ userId: _u, ...notification }) => notification));
    }),

    http.post(api('/notifications/read-all'), ({ request }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      for (const notification of inbox(user)) notification.read = true;
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}
