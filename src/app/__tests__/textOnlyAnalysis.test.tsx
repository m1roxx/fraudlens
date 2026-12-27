import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router';

import AnalysesPage from '@/pages/analyses';
import CallDetailPage from '@/pages/call-detail';
import { baseApi, tokenStorage } from '@/shared/api';
import { i18n } from '@/shared/i18n';
import type { StoredAnalysis } from '@mocks/db';
import { createTestServer } from '@mocks/server';

const { db, server } = createTestServer();

beforeAll(async () => {
  server.listen({ onUnhandledFrame: 'error' });
  await i18n.changeLanguage('en');
  tokenStorage.set('mock.u-1');
});
afterAll(() => {
  server.close();
  tokenStorage.clear();
});

function open(path: string) {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/calls/:callId" element={<CallDetailPage />} />
          <Route path="/analyses" element={<AnalysesPage />} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
}

const job = (id: string, analyzer: string): StoredAnalysis => ({
  id,
  fileName: `${id}.wav`,
  status: 'done',
  analyzer,
  createdAt: new Date().toISOString(),
  finishedAt: new Date().toISOString(),
  callId: 'C-1120',
  error: null,
  requestedBy: 'u-1',
  readyAt: 0,
  file: new Blob(),
});

describe('a call analysed by the text alone', () => {
  it('shows the missing models, the unknown scenario and the risk after every utterance', async () => {
    open('/calls/C-1120');
    expect(await screen.findByText('Final risk (text only)', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getAllByText('No model')).toHaveLength(2);
    expect(screen.getByText('Not determined', { selector: 'dd' })).toBeInTheDocument();
    expect(screen.getByText(/is the risk of the call up to that moment/)).toBeInTheDocument();
    expect(screen.getByText(/назовите код/).closest('li')).toHaveTextContent('alertHigh · 0.85');
  });

  it('explains the analysers that made the results on the page', async () => {
    db.analyses.push(job('new', 'text'), job('old', 'stub'));
    open('/analyses');
    expect(await screen.findByText('Text-only analyser', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('Placeholder analyser')).toBeInTheDocument();
    expect(screen.getByText('new.wav').parentElement).toHaveTextContent('· Text only');
    expect(screen.getByText('old.wav').parentElement).toHaveTextContent('· Placeholder');
  });
});
