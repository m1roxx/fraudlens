import type { ReactNode } from 'react';
import { Provider as StoreProvider } from 'react-redux';

import { ThemeProvider } from '@/shared/lib/theme';
import { Toaster } from '@/shared/ui/sonner';

import type { AppStore } from './model/store';

/** Everything the tree needs from above: the store, the theme and the toasts. */
export function AppProviders({ store, children }: { store: AppStore; children: ReactNode }) {
  return (
    <StoreProvider store={store}>
      <ThemeProvider>
        {children}
        <Toaster position="top-right" />
      </ThemeProvider>
    </StoreProvider>
  );
}
