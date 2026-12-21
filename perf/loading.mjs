import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import lighthouse, { desktopConfig } from 'lighthouse';
import { chromium } from 'playwright-core';

import { serve } from './server.mjs';

const freePort = () =>
  new Promise((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

/**
 * The network is really slowed down, to a 10 Mbit/s line. The default of Lighthouse, a simulation after a
 * fast load, does not see that this app paints only after its JavaScript has been downloaded and run.
 */
const config = {
  ...desktopConfig,
  settings: {
    ...desktopConfig.settings,
    throttlingMethod: 'devtools',
    throttling: {
      ...desktopConfig.settings.throttling,
      requestLatencyMs: 40,
      downloadThroughputKbps: 10 * 1024,
      uploadThroughputKbps: 10 * 1024,
    },
  },
};

/** One Lighthouse run (desktop preset) in a fresh browser profile, so the cache is always cold. */
async function audit(url, path, signedIn) {
  const profile = mkdtempSync(join(tmpdir(), 'fraudlens-perf-'));
  const port = await freePort();
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    args: [`--remote-debugging-port=${port}`],
  });
  try {
    const page = await context.newPage();
    await page.goto(`${url}/__blank`);
    await page.evaluate((withToken) => {
      localStorage.setItem('fraudlens.language', 'en');
      localStorage.setItem('fraudlens.mock', JSON.stringify({ latencyMs: 0, failureRate: 0 }));
      if (withToken) localStorage.setItem('fraudlens.token', 'mock.u-1');
    }, signedIn);
    const run = await lighthouse(
      `${url}${path}`,
      { port, output: 'html', onlyCategories: ['performance'], disableStorageReset: true, logLevel: 'error' },
      config,
    );
    const { audits, categories } = run.lhr;
    const requests = audits['network-requests'].details.items;
    const scripts = requests.filter((item) => item.resourceType === 'Script');
    return {
      metrics: {
        score: Math.round(categories.performance.score * 100),
        fcpMs: audits['first-contentful-paint'].numericValue,
        lcpMs: audits['largest-contentful-paint'].numericValue,
        speedIndexMs: audits['speed-index'].numericValue,
        tbtMs: audits['total-blocking-time'].numericValue,
        scriptKb: scripts.reduce((sum, item) => sum + item.transferSize, 0) / 1000,
        unusedScriptKb: (audits['unused-javascript'].details?.overallSavingsBytes ?? 0) / 1000,
      },
      scripts: scripts.map((item) => ({ file: new URL(item.url).pathname, kb: item.transferSize / 1000 })),
      html: run.report,
      finalUrl: run.lhr.finalDisplayedUrl,
    };
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

export async function measureLoading(dist) {
  const server = await serve(dist);
  try {
    const login = await audit(server.url, '/login', false);
    const corpus = await audit(server.url, '/corpus', true);
    if (!login.finalUrl.endsWith('/login') || !corpus.finalUrl.endsWith('/corpus')) {
      throw new Error(`Audited the wrong page: ${login.finalUrl}, ${corpus.finalUrl}`);
    }
    return { login, corpus };
  } finally {
    server.close();
  }
}

/** The JavaScript files of a build and those index.html loads before anything is shown. */
export function describeBundle(dist) {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const chunks = readdirSync(join(dist, 'assets'))
    .filter((name) => name.endsWith('.js'))
    .map((name) => {
      const body = readFileSync(join(dist, 'assets', name));
      return { name, kb: body.length / 1000, gzipKb: gzipSync(body).length / 1000, initial: html.includes(name) };
    })
    .sort((a, b) => b.kb - a.kb);
  const initial = chunks.filter((chunk) => chunk.initial);
  const sum = (key) => initial.reduce((total, chunk) => total + chunk[key], 0);
  return { initialKb: sum('kb'), initialGzipKb: sum('gzipKb'), chunks };
}
