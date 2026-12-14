import { BrowserRouter } from 'react-router';

import type { AppStore } from './model/store';
import { AppProviders } from './providers';
import { AppRouter } from './router';

export function App({ store }: { store: AppStore }) {
  return (
    <AppProviders store={store}>
      <BrowserRouter>
        <AppRouter />
      </BrowserRouter>
    </AppProviders>
  );
}
