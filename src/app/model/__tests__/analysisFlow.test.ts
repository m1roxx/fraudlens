import { File as NodeFile } from 'node:buffer';

import { uploadRecordingApi } from '@/features/upload-recording';
import { analysisApi } from '@/entities/analysis';
import { callApi } from '@/entities/call';
import { notificationApi } from '@/entities/notification';
import { sessionApi } from '@/entities/session';
import { tokenStorage } from '@/shared/api';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@mocks/db';
import { createTestServer } from '@mocks/server';

import { createAppStore } from '../store';

const { db, server } = createTestServer();

// jsdom brings its own FormData and File, but the request is sent by Node's fetch, which only
// understands Node's classes and would lose the file name. A browser has one set of both, so the
// tests use Node's: File from node:buffer, FormData taken from a Node response.
beforeAll(async () => {
  vi.stubGlobal('File', NodeFile);
  vi.stubGlobal('FormData', (await new Response(new URLSearchParams()).formData()).constructor);
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => tokenStorage.clear());
afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

describe('analysing an uploaded recording', () => {
  it('queues the job and, once it is finished, refreshes what depends on the corpus', async () => {
    const store = createAppStore();
    await store.dispatch(sessionApi.endpoints.login.initiate({ email: DEMO_EMAIL, password: DEMO_PASSWORD }));
    // The header bell keeps the inbox subscribed; the page keeps the list of jobs.
    await store.dispatch(notificationApi.endpoints.getNotifications.initiate());
    const jobs = store.dispatch(analysisApi.endpoints.getAnalyses.initiate());
    const inbox = () => notificationApi.endpoints.getNotifications.select()(store.getState()).data ?? [];
    const before = inbox().length;

    const file = new File(['RIFF'], 'call.wav', { type: 'audio/wav' });
    const submitted = await store.dispatch(
      uploadRecordingApi.endpoints.submitAnalysis.initiate({ file, language: 'kk' }),
    );
    expect(submitted.data).toMatchObject({ fileName: 'call.wav', status: 'queued', callId: null });

    // The upload invalidates the list, which now shows the job still running.
    await vi.waitFor(() => expect(analysisApi.endpoints.getAnalyses.select()(store.getState()).data).toHaveLength(1));
    expect(inbox()).toHaveLength(before);

    // The "analysis" is over: the next poll sees the job done.
    for (const job of db.analyses) job.readyAt = 0;
    const polled = await jobs.refetch();
    expect(polled.data?.[0]).toMatchObject({ status: 'done', callId: expect.stringMatching(/^C-\d+$/) });

    // The uploaded file is now the recording of that call.
    const callId = polled.data?.[0]?.callId ?? '';
    const call = await store.dispatch(callApi.endpoints.getCall.initiate(callId));
    expect(call.data?.hasRecording).toBe(true);
    const audio = await fetch(`http://localhost/api/v1/calls/${callId}/audio`, {
      headers: { Authorization: `Bearer ${tokenStorage.get()}` },
    });
    expect(await audio.text()).toBe('RIFF');

    // upload-recording knows nothing about notifications: the app layer refetches the inbox.
    await vi.waitFor(() => expect(inbox()).toHaveLength(before + 1));
    expect(inbox()[0]).toMatchObject({ title: 'Analysis finished', read: false });
  });

  it('rejects a file that is not audio', async () => {
    const store = createAppStore();
    await store.dispatch(sessionApi.endpoints.login.initiate({ email: DEMO_EMAIL, password: DEMO_PASSWORD }));

    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    const result = await store.dispatch(uploadRecordingApi.endpoints.submitAnalysis.initiate({ file }));

    expect(result.error).toMatchObject({ status: 415 });
    expect(db.analyses).toHaveLength(1);
  });
});
