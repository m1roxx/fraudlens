/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * `vite build --mode profiling` keeps the render timings of React and the names of
 * the components in a production build, so that they can be measured.
 */
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      ...(mode === 'profiling' && { 'react-dom/client': 'react-dom/profiling' }),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@mocks': fileURLToPath(new URL('./mocks', import.meta.url)),
    },
  },
  build: mode === 'profiling' ? { rolldownOptions: { output: { keepNames: true } } } : undefined,
  server: {
    // With VITE_API_MOCK=false the requests go to the backend from `backend/` (see its README).
    proxy: { '/api': process.env.VITE_API_PROXY ?? 'http://localhost:8000' },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    css: false,
    // Node's fetch needs an absolute URL; the mock handlers match any origin.
    env: { VITE_API_URL: 'http://localhost/api/v1' },
  },
}));
