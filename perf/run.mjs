/**
 * Measures versions of the app: node perf/run.mjs [--runs=5] <git ref or name=ref>...
 *
 * Every version is checked out into a temporary worktree and built twice: as the ordinary
 * production build (loading, latency, memory) and as the profiling build (rendering work).
 * The medians go to perf/results/<name>.json, the Lighthouse reports next to them.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { measureLatency, measureRenders } from './interactions.mjs';
import { describeBundle, measureLoading } from './loading.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const runs = Number(args.find((arg) => arg.startsWith('--runs='))?.slice(7) ?? 5);
const refs = args.filter((arg) => !arg.startsWith('--'));
const exec = (command, params, cwd = root) => execFileSync(command, params, { cwd, stdio: ['ignore', 'pipe', 'inherit'] });

/** Median of every number in a list of objects of the same shape. */
function median(samples) {
  if (typeof samples[0] === 'number') {
    const sorted = [...samples].sort((a, b) => a - b);
    const middle = sorted.length / 2;
    return sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
  }
  return Object.fromEntries(Object.keys(samples[0]).map((key) => [key, median(samples.map((sample) => sample[key]))]));
}

async function repeat(label, measure) {
  const samples = [];
  for (let i = 0; i < runs; i += 1) {
    process.stdout.write(`\r  ${label} ${i + 1}/${runs} `);
    samples.push(await measure());
  }
  console.log();
  return samples;
}

mkdirSync(join(root, 'perf/results'), { recursive: true });
for (const target of refs) {
  const [name, ref = name] = target.split('=');
  console.log(name);
  const tree = join(mkdtempSync(join(tmpdir(), 'fraudlens-')), 'app');
  exec('git', ['worktree', 'add', '--detach', tree, ref]);
  try {
    symlinkSync(join(root, 'node_modules'), join(tree, 'node_modules'));
    const vite = join(root, 'node_modules/vite/bin/vite.js');
    exec('node', [vite, 'build', '--logLevel', 'error'], tree);
    exec('node', [vite, 'build', '--logLevel', 'error', '--mode', 'profiling', '--outDir', 'dist-profiling'], tree);

    const dist = join(tree, 'dist');
    const loading = await repeat('loading', () => measureLoading(dist));
    const latency = await repeat('latency', () => measureLatency(dist));
    const renders = await repeat('renders', () => measureRenders(join(tree, 'dist-profiling')));
    const result = {
      name,
      commit: exec('git', ['rev-parse', '--short', `${ref}^{commit}`]).toString().trim(),
      measuredAt: new Date().toISOString(),
      machine: `${cpus()[0].model}, Node.js ${process.version}`,
      runs,
      bundle: describeBundle(dist),
      loading: {
        login: median(loading.map((sample) => sample.login.metrics)),
        corpus: median(loading.map((sample) => sample.corpus.metrics)),
      },
      latency: median(latency),
      latencySamples: latency,
      renders: median(renders),
    };
    const file = join(root, 'perf/results', name.replaceAll('/', '-'));
    writeFileSync(`${file}.json`, `${JSON.stringify(result, null, 2)}\n`);
    for (const page of ['login', 'corpus']) writeFileSync(`${file}.lighthouse-${page}.html`, loading.at(-1)[page].html);
  } finally {
    exec('git', ['worktree', 'remove', '--force', tree]);
  }
}
