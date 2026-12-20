import './styles.css';
import '@/shared/i18n';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { env } from '@/shared/config';

import { App } from './App';
import { createAppStore } from './model/store';
import { preloadPage } from './router';

/** Starts the MSW mock of the API. With a real backend this step is skipped. */
async function enableMocking() {
  if (!env.useMockApi) return;
  const { worker } = await import('@mocks/browser');
  await worker.start({ onUnhandledFrame: 'bypass', quiet: true });
}

preloadPage(window.location.pathname);

void enableMocking().then(() => {
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <App store={createAppStore()} />
    </StrictMode>,
  );
});
