import { chromium } from 'playwright-core';

import { serve } from './server.mjs';

const ROWS = '[data-testid="corpus-rows"] [role="row"]';

/** What a user does on the Corpus page. Every step is one or more single interactions. */
const STEPS = {
  search: async (page) => {
    await page.getByRole('searchbox').focus();
    for (const letter of 'банк') {
      await page.keyboard.insertText(letter);
      await settle(page);
    }
  },
  threshold: async (page) => {
    await page.getByRole('slider').focus();
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press('ArrowRight');
      await settle(page);
    }
  },
  sort: async (page) => {
    await page.getByRole('button', { name: 'Risk', exact: true }).click();
    await settle(page);
  },
  open: async (page) => {
    await page.locator(ROWS).nth(2).click();
    await settle(page);
  },
};
export const STEP_NAMES = Object.keys(STEPS);

/** Waits until the page has painted and has been idle. */
const settle = (page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestIdleCallback(() => done())))),
  );

/** Runs in the page before the app: signs in to the mock API and switches its artificial delay off. */
function prepare() {
  localStorage.setItem('fraudlens.token', 'mock.u-1');
  localStorage.setItem('fraudlens.language', 'en');
  localStorage.setItem('fraudlens.mock', JSON.stringify({ latencyMs: 0, failureRate: 0 }));
}

/**
 * Runs in the page before React: listens to its commits the way React DevTools does.
 * A component counts as rendered if React called it in the commit.
 */
function countRenders() {
  const PERFORMED_WORK = 1;
  const COMPONENT_TAGS = new Set([0, 1, 11, 14, 15]);
  const totals = { commits: 0, ms: 0, components: 0, rows: 0 };
  window.__renders = totals;

  const visit = (fiber) => {
    for (let node = fiber; node; node = node.sibling) {
      const before = node.alternate;
      if (COMPONENT_TAGS.has(node.tag) && (!before || node.flags & PERFORMED_WORK)) {
        totals.components += 1;
        const type = node.type?.type ?? node.type?.render ?? node.type;
        if (type?.name === 'TurnTableRow') totals.rows += 1;
      }
      // The same child means that React skipped this subtree.
      if (!before || node.child !== before.child) visit(node.child);
    }
  };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject: () => 1,
    checkDCE() {},
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    onCommitFiberRoot(_, root) {
      totals.commits += 1;
      totals.ms += root.current.actualDuration ?? 0;
      visit(root.current.child);
    },
  };
}

/** Runs in the page: the delay from an input to the next painted frame (Event Timing, the source of INP). */
function watchInteractions() {
  window.__latencies = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.interactionId || entry.name === 'input') window.__latencies.push(entry.duration);
    }
  }).observe({ type: 'event', durationThreshold: 16, buffered: true });
}

async function openCorpus(browser, url, scripts) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  for (const script of [prepare, ...scripts]) await page.addInitScript(script);
  const cdp = await context.newCDPSession(page);
  await page.goto(`${url}/corpus`);
  await page.locator(ROWS).first().waitFor();
  const readyMs = await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(performance.now()))));
  // The chart may come later than the table; the steps start only when the page is complete.
  await page.locator('.recharts-surface').first().waitFor();
  await settle(page);
  return { context, page, cdp, readyMs };
}

/** Latency, memory and DOM size, on the ordinary production build. */
export async function measureLatency(dist) {
  const server = await serve(dist);
  const browser = await chromium.launch({ channel: 'chrome' });
  const result = {};
  try {
    for (const name of STEP_NAMES) {
      const { context, page, cdp, readyMs } = await openCorpus(browser, server.url, [watchInteractions]);
      if (name === STEP_NAMES[0]) {
        // From the navigation to the first frame with the table, without network throttling.
        result.ready = readyMs;
        result.domNodes = await page.evaluate(() => document.querySelectorAll('*').length);
        await cdp.send('HeapProfiler.collectGarbage');
        result.heapMb = (await cdp.send('Runtime.getHeapUsage')).usedSize / 2 ** 20;
      }
      await page.evaluate(() => void (window.__latencies.length = 0));
      await STEPS[name](page);
      await page.waitForTimeout(100);
      // Nothing reported means that every interaction took less than 16 ms.
      result[name] = Math.max(0, ...(await page.evaluate(() => window.__latencies)));
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  return result;
}

/** Rendering work of React, on the profiling build. */
export async function measureRenders(dist) {
  const server = await serve(dist);
  const browser = await chromium.launch({ channel: 'chrome' });
  const result = {};
  const read = (page) => page.evaluate(() => ({ ...window.__renders }));
  try {
    for (const name of STEP_NAMES) {
      const { context, page } = await openCorpus(browser, server.url, [countRenders]);
      const before = await read(page);
      if (name === STEP_NAMES[0]) result.load = before;
      await STEPS[name](page);
      const after = await read(page);
      result[name] = Object.fromEntries(Object.keys(after).map((key) => [key, after[key] - before[key]]));
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  return result;
}
