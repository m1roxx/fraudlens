# Performance of the Corpus page (Assignment 2)

The Corpus page shows all **8,706 utterances** of the synthetic text corpus with the risk of the
baseline model, filters, sorting, an alarm threshold and metrics recomputed for every threshold. It was
written first without any performance work (tag `a2-initial`) and then optimised step by step (tag
`a2-optimized`). Every step is a separate commit and was measured on its own.

| Version | Ref |
|---|---|
| Initial | `a2-initial` |
| + `useMemo` for derived data, cached `Intl` formatters | `91f3d1a` |
| + `React.memo`, `useCallback` | `627a2bc` |
| + virtualisation with `react-window` | `f153040` |
| + `React.lazy` for the pages and the chart, vendor chunk | `c2e3743` |
| + preload of the page of the opened address (final) | `a2-optimized` |
| Experiment: the initial version with virtualisation only | `a2-virtualization-only` |

## How it was measured

`pnpm perf <ref>...` (see [`perf/`](../perf/)) checks every version out into a temporary worktree, builds
it and measures it in Chrome 159 on Apple M2, Node.js v26.11.0, 5 runs, median.

- **Response** to an interaction: the longest Event Timing entry (the source of INP), from the input to
  the next painted frame. 16 ms is the smallest value the browser reports.
- **React work**: the commits of React, read the way React DevTools reads them, on a profiling build
  (`vite build --mode profiling`). "Rows rendered" counts the calls of the row component.
- **Loading**: Lighthouse 13, desktop preset, with the network really throttled to 10 Mbit/s and 40 ms,
  and a fresh browser profile on every run.
- The data come from the mock API without artificial delay, the same in every version.

The report of the assignment and the profiler screenshots: [`assignment-2/`](assignment-2/).
Raw numbers: [`perf/results/`](../perf/results/). The Lighthouse reports are written next to them.

## Initial against optimised

| Metric | Initial | Optimised | Change |
|---|---:|---:|---:|
| Table on screen after opening the page, ms | 1 884 | 335 | -82% |
| DOM elements on the page | 113 471 | 527 | -99.5% |
| JS heap after loading, MB | 59.3 | 12.4 | -79% |
| Response to typing in the search, ms | 312 | ≤ 16 | ≥ -95% |
| Response to a step of the threshold slider, ms | 320 | 24 | -93% |
| Response to sorting by risk, ms | 1 240 | 56 | -95% |
| Response to opening a call, ms | 856 | 56 | -93% |
| React render time, threshold (5 steps), ms | 1 294 | 30 | -98% |
| Components rendered, threshold (5 steps) | 90 295 | 3 390 | -96% |
| Rows rendered, threshold (5 steps) | 43 530 | 0 | -100% |
| Initial JavaScript, kB | 1 266 | 738 | -42% |
| Initial JavaScript, gzip, kB | 377 | 236 | -37% |
| Lighthouse, Corpus page: score | 66 | 99 | +50% |
| Lighthouse, Corpus page: Total Blocking Time, ms | 1 771 | 8 | -100% |
| Lighthouse, Corpus page: Speed Index, ms | 1 804 | 892 | -51% |
| Lighthouse, Corpus page: LCP, ms | 742 | 680 | -8% |
| Lighthouse, login page: score | 99 | 97 | -2% |
| Lighthouse, login page: FCP, ms | 744 | 951 | +28% |
| Lighthouse, login page: JavaScript downloaded, kB | 539 | 441 | -18% |
| Lighthouse, login page: unused JavaScript, kB | 301 | 165 | -45% |

## Step by step

| | Initial | + useMemo | + React.memo, useCallback | + react-window | + lazy loading | + preload (final) |
|---|---:|---:|---:|---:|---:|---:|
| Table on screen, ms | 1 884 | 1 869 | 1 857 | 357 | 359 | 335 |
| DOM elements | 113 471 | 113 471 | 113 471 | 504 | 527 | 527 |
| Heap, MB | 59.3 | 59.4 | 59.2 | 12.5 | 12.4 | 12.4 |
| Search, ms | 312 | 232 | 112 | 16 | 16 | 16 |
| Threshold, ms | 320 | 200 | 56 | 24 | 24 | 24 |
| Sort, ms | 1 240 | 1 136 | 936 | 48 | 48 | 56 |
| Open a call, ms | 856 | 752 | 576 | 48 | 56 | 56 |
| React time, threshold, ms | 1 294 | 650 | 80 | 28 | 31 | 30 |
| Rows rendered, threshold | 43 530 | 43 530 | 507 | 0 | 0 | 0 |
| React time, sort, ms | 975 | 828 | 8 | 5 | 7 | 7 |
| Components rendered, sort | 18 059 | 18 059 | 14 | 75 | 75 | 75 |
| Initial JS, gzip kB | 377 | 377 | 377 | 384 | 236 | 236 |
| Lighthouse TBT, Corpus, ms | 1 771 | 2 076 | 2 048 | 3 | 10 | 8 |
| Lighthouse FCP, login, ms | 744 | 722 | 732 | 737 | 929 | 951 |

## Which technique did what

| | Initial | Memoisation only (step 2) | Virtualisation only | Both (step 3) |
|---|---:|---:|---:|---:|
| Sort, ms | 1 240 | 936 | 56 | 48 |
| Open a call, ms | 856 | 576 | 56 | 48 |
| Threshold, ms | 320 | 56 | 24 | 24 |
| Search, ms | 312 | 112 | 24 | 16 |
| Table on screen, ms | 1 884 | 1 857 | 356 | 357 |
| Lighthouse TBT, Corpus, ms | 1 771 | 2 048 | 5 | 3 |

- **Virtualisation gave the largest effect.** The initial version keeps 113 thousand elements in the DOM.
  After memoisation React needs 8 ms to sort, yet the response is still 936 ms: the rest is the
  browser's style and layout work on that DOM. Virtualisation alone
  brings every interaction under 60 ms and the table on screen from 1.9 to 0.36 s.
- **`React.memo` and `useCallback` cut the work of React** (5 threshold steps: 43,530 row renders to 507;
  sorting: 975 to 8 ms), but the response stayed 0.6–0.9 s, because the browser still lays out every row
  of the table.
- **A part of the "React time" of a sort is the browser's layout.** The chart rendered on every sort, and
  Recharts reads the length of its line (`getTotalLength()`) while rendering, which forces the layout of
  the whole table: about 600 of the 975 ms. `React.memo` on the chart moves this layout out of React, but
  the browser still does it, so the response stays 936 ms until the rows leave the DOM.
- **`useMemo` with cached formatters halved the work of React** on the threshold (1,294 to 650 ms), but
  the response improved less (320 to 200 ms, sorting 1,240 to 1,136 ms): every row was still rendered.
- With virtualisation, memoisation matters again: without it a step of the threshold renders every
  visible row (75 renders) instead of none, and sorting renders 708 components instead of 75.
- **Lazy loading cut the initial JavaScript by 37%** (gzip), mostly the chart library (Recharts) and the
  pages. It made the first paint of the login page slower (FCP +207 ms): with
  40 ms of latency the page code now comes after the entry chunk.
- **Lazy loading without preload made the Corpus page worse:** the page chunk was requested only after
  the first render, and React held the page back for up to 300 ms after the fallback (the throttle of
  Suspense). The table came after 0.33 or 0.92 s (median 0.36). The preload of the page of the opened
  address at start-up removed it: 0.33 s in every run.

## Trade-offs

- **Complexity.** Memoised components must get stable props: callbacks through `useCallback`, consequences
  of the threshold (`outcome`, `alarm`) instead of the threshold itself, the row style kept outside the
  memoised row. A wrong dependency shows stale data and no test catches it at once.
- **Memory.** `useMemo` keeps the flattened rows and the filtered and sorted copies (arrays of
  references, not copies of the text); the heap still fell from 59 to 12 MB because the DOM is small.
- **Virtualisation.** All rows have one height, so long utterances are cut after two lines (the whole call
  is in the side panel). The browser's own search (Ctrl+F) finds only the rows in sight; the page has
  its own search. Screen readers get the size of the table from `aria-rowcount`.
- **Lazy loading.** More requests and a round trip more on the first page; a fallback while a chunk loads.
- **Measurement.** One machine (Apple M2) without CPU throttling; on a slower laptop the initial
  version would be slower still. The numbers of the model on this page are not results of the thesis.
