/*
 * SyncOps Stack Profiler — benchmark + correctness self-checks (prototype).
 *
 * Run: node profiler/bench.mjs     (exit code 0 = all checks passed)
 *
 * Two parts:
 *   1. Correctness: a small hand-written fingerprint set with known page
 *      contexts — detection, confidence accumulation + cap, the >= 100
 *      threshold, version extraction, implies and excludes must all
 *      behave exactly as SCHEMA.md documents.
 *   2. Benchmark: index-build and per-page match times for synthetic
 *      stress datasets (500 / 2,000 / 7,500 fingerprints, generated
 *      deterministically) and for the real dataset in stack-data.js when
 *      present, against small / medium / large synthetic page contexts
 *      (5 / 30 / 120 script URLs).
 *
 * These numbers are a PROTOTYPE GATE (build order step 1): they say
 * whether the indexed design is fast enough on real page shapes before
 * any product code is written. They are Node numbers, not Chrome
 * numbers — the side-panel benchmark in a real browser is a later step.
 */
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const Stack = require(join(here, 'stack-matcher.js'));

let passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  PASS  ' + name); }
  else { failed++; console.log('  FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}
function section(t) { console.log('\n' + t); }
function byId(results, id) { return results.find((r) => r.id === id) || null; }

/* ================= 1. correctness ================= */
section('correctness — hand-written fingerprints, known contexts');

const FIXTURE = [
  {
    id: 'wordpress', name: 'WordPress', category: 'CMS',
    signals: {
      scriptPatterns: ['wp-content', 'wp-includes'],
      meta: { generator: 'WordPress' }
    },
    confidence: { script: 80, meta: 90 }
  },
  {
    id: 'woocommerce', name: 'WooCommerce', category: 'Ecommerce',
    signals: { globals: ['wc'], scriptPatterns: ['woocommerce'] },
    confidence: { global: 100, script: 80 },
    implies: ['wordpress']
  },
  {
    id: 'jquery', name: 'jQuery', category: 'JavaScript libraries',
    signals: { globals: ['jQuery'] },
    confidence: { global: 100 },
    version: { from: 'script', pattern: 'jquery[-/]([0-9]+\\.[0-9]+\\.[0-9]+)', group: 1 }
  },
  {
    id: 'combo', name: 'ComboLib', category: 'Analytics',
    signals: { scriptPatterns: ['combolib'], resourceHosts: ['combo.example.com'] },
    confidence: { script: 80, resource: 60 }
  },
  {
    id: 'weakling', name: 'WeakLib', category: 'JavaScript libraries',
    signals: { scriptPatterns: ['weaklib'] },
    confidence: { script: 80 }
  },
  {
    id: 'ghost', name: 'Ghost', category: 'CMS',
    signals: { globals: ['GhostGlobal'] },
    confidence: { global: 100 }
  },
  {
    id: 'shopa', name: 'Shop A', category: 'Ecommerce',
    signals: { globals: ['ShopA'] },
    confidence: { global: 100 },
    excludes: ['shopb']
  },
  {
    id: 'shopb', name: 'Shop B', category: 'Ecommerce',
    signals: { globals: ['ShopB'] },
    confidence: { global: 100 }
  }
];
const fixtureMatcher = Stack.createMatcher(FIXTURE);

/* WordPress: meta (90) + script (80) combine past the threshold, cap 100 */
{
  const r = fixtureMatcher.match({
    globalsPresent: [], cookieNames: [], domSelectorsPresent: [], resourceUrls: [],
    meta: { generator: 'WordPress 6.4.2' },
    srcs: ['https://site.example/wp-content/themes/twenty/app.js']
  });
  const wp = byId(r, 'wordpress');
  check('wordpress detected from meta + script', !!wp);
  check('wordpress confidence capped at 100 (90 + 80)', wp && wp.confidence === 100,
    wp && String(wp.confidence));
  check('wordpress evidence names both signal types',
    !!wp && wp.evidence.some((e) => e.indexOf('meta') === 0) &&
    wp.evidence.some((e) => e.indexOf('script') === 0),
    wp && wp.evidence.join(' | '));
}

/* jQuery: global alone reaches 100; version pulled from the script URL */
{
  const r = fixtureMatcher.match({
    globalsPresent: ['jQuery'], cookieNames: [], domSelectorsPresent: [], resourceUrls: [],
    meta: {}, srcs: ['https://cdn.example.com/jquery-3.7.1.min.js']
  });
  const jq = byId(r, 'jquery');
  check('jquery detected from its global', !!jq && jq.confidence === 100);
  check('jquery version extracted (3.7.1)', !!jq && jq.version === '3.7.1', jq && jq.version);
}

/* Below threshold: a lone 80-confidence script signal must NOT report */
{
  const r = fixtureMatcher.match({
    globalsPresent: [], cookieNames: [], domSelectorsPresent: [], resourceUrls: [],
    meta: {}, srcs: ['https://cdn.example.com/weaklib.js']
  });
  check('weakling (script 80 alone) is NOT reported', !byId(r, 'weakling'));
}

/* Two mid-weight signals combine: script 80 + resource 60 = 140 -> 100 */
{
  const r = fixtureMatcher.match({
    globalsPresent: [], cookieNames: [], domSelectorsPresent: [], meta: {},
    srcs: ['https://cdn.example.com/combolib.js'],
    resourceUrls: ['https://combo.example.com/beacon?x=1']
  });
  const combo = byId(r, 'combo');
  check('combo detected from script + resource', !!combo && combo.confidence === 100);
  const rOnly = fixtureMatcher.match({
    globalsPresent: [], cookieNames: [], domSelectorsPresent: [], meta: {},
    srcs: [], resourceUrls: ['https://combo.example.com/beacon?x=1']
  });
  check('combo NOT reported from resource (60) alone', !byId(rOnly, 'combo'));
}

/* Absent technology never fires */
{
  const r = fixtureMatcher.match({
    globalsPresent: ['SomethingElse'], cookieNames: [], domSelectorsPresent: [],
    resourceUrls: [], meta: {}, srcs: ['https://a.example/b.js']
  });
  check('ghost (global absent) is NOT reported', !byId(r, 'ghost'));
  check('empty-ish page reports nothing at all', r.length === 0, r.map((x) => x.id).join(','));
}

/* Implies: WooCommerce present -> WordPress added, marked as implied */
{
  const r = fixtureMatcher.match({
    globalsPresent: ['wc'], cookieNames: [], domSelectorsPresent: [],
    resourceUrls: [], meta: {}, srcs: []
  });
  const wp = byId(r, 'wordpress');
  check('woocommerce detected from its global', !!byId(r, 'woocommerce'));
  check('wordpress added by implies', !!wp && wp.confidence === 100);
  check('implied evidence says so', !!wp && wp.evidence.join(' ').indexOf('implied by woocommerce') >= 0,
    wp && wp.evidence.join(' | '));
}

/* Excludes: Shop A present drops Shop B even though both fired */
{
  const r = fixtureMatcher.match({
    globalsPresent: ['ShopA', 'ShopB'], cookieNames: [], domSelectorsPresent: [],
    resourceUrls: [], meta: {}, srcs: []
  });
  check('shopa reported', !!byId(r, 'shopa'));
  check('shopb dropped by excludes', !byId(r, 'shopb'));
}

/* Resource host rules match signatures.js (subdomain + host/path) */
check('resource rule: subdomain of host/path entry matches',
  Stack.matchResourceEntry('https://www.facebook.com/tr?id=1', 'facebook.com/tr'));
check('resource rule: wrong path does not match',
  !Stack.matchResourceEntry('https://www.facebook.com/other?id=1', 'facebook.com/tr'));
check('resource rule: self-hosted file entry matches by basename',
  Stack.matchResourceEntry('https://self.example/analytics/matomo.php', 'matomo.php'));

/* Literal-token pre-filter: token is a substring of its pattern */
check('literal token is a substring of the pattern',
  'connect.facebook.net'.indexOf(Stack.literalToken('connect.facebook.net')) >= 0 &&
  Stack.literalToken('a.b') === null);

/* ================= 2. benchmark ================= */
section('benchmark — synthetic stress datasets x synthetic page contexts');

/* Deterministic PRNG so the numbers are reproducible run to run. */
function lcg(seed) {
  let s = seed >>> 0;
  return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const CATEGORIES = ['CMS', 'Ecommerce', 'JavaScript libraries', 'Analytics', 'Payments', 'Chat', 'CDN'];
function syntheticDataset(n, seed) {
  const rnd = lcg(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    const sig = {
      globals: ['synthGlobal' + i],
      scriptPatterns: ['cdn' + i + '.assets-example.com/synth-lib-' + i + '.js'],
      resourceHosts: ['api' + i + '.track-example.com']
    };
    if (i % 3 === 0) sig.cookies = ['_synth_' + i];
    if (i % 4 === 0) sig.dom = ['.synth-widget-' + i];
    if (i % 5 === 0) sig.meta = { generator: 'SynthGen' + i };
    out.push({
      id: 'synth-' + i, name: 'Synth ' + i,
      category: CATEGORIES[Math.floor(rnd() * CATEGORIES.length)],
      signals: sig,
      confidence: { global: 100, script: 80, resource: 60, meta: 90, cookie: 70, dom: 50 }
    });
  }
  return out;
}

function syntheticPage(dataset, scriptCount, plantCount) {
  const srcs = [], globalsPresent = [], resourceUrls = [], cookieNames = [], domSelectorsPresent = [];
  for (let k = 0; k < scriptCount; k++) {
    srcs.push('https://static' + k + '.filler-example.net/assets/app-' + k + '.js');
  }
  globalsPresent.push('React', 'Vue', '__REACT_DEVTOOLS_GLOBAL_HOOK__');
  cookieNames.push('session_id', 'cart_token', '_ga');
  domSelectorsPresent.push('.header', '.footer', '#app');
  /* Plant real matches for the first `plantCount` fingerprints so the
   * matcher does genuine candidate verification, not just misses. */
  for (let i = 0; i < Math.min(plantCount, dataset.length); i++) {
    const sig = dataset[i].signals || {};
    (sig.scriptPatterns || []).forEach((p) => srcs.push('https://' + p));
    (sig.globals || []).forEach((g) => globalsPresent.push(g));
    (sig.resourceHosts || []).forEach((h) => resourceUrls.push('https://' + h + '/collect'));
    (sig.cookies || []).forEach((c) => cookieNames.push(c + '=1'));
    (sig.dom || []).forEach((d) => domSelectorsPresent.push(d));
  }
  return { globalsPresent, srcs, resourceUrls, meta: {}, cookieNames, domSelectorsPresent };
}

function loadRealDataset() {
  const p = join(here, 'stack-data.js');
  if (!existsSync(p)) return null;
  try {
    const mod = require(p);
    const arr = Array.isArray(mod) ? mod
      : (mod && (mod.STACK || mod.FINGERPRINTS || mod.STACK_DATA || mod.default || mod.fingerprints)) || null;
    return Array.isArray(arr) && arr.length > 0 ? arr : null;
  } catch (e) {
    console.log('  (stack-data.js present but could not be loaded: ' + e.message + ')');
    return null;
  }
}

function timeMs(fn) {
  const t0 = performance.now();
  const out = fn();
  return { ms: performance.now() - t0, out };
}

const PAGES = [
  { label: 'small', scripts: 5 },
  { label: 'medium', scripts: 30 },
  { label: 'large', scripts: 120 }
];

const datasets = [];
const real = loadRealDataset();
if (real) datasets.push({ label: 'real (stack-data.js)', fps: real });
else console.log('  (no stack-data.js yet — real-dataset row skipped)');
[500, 2000, 7500].forEach((n) => {
  datasets.push({ label: 'synthetic-' + n, fps: syntheticDataset(n, 42000 + n) });
});

console.log('\n  Dataset            Techs  Page    Scripts  Index build (ms)  Match avg (ms)  Hits');
console.log('  ' + '-'.repeat(92));

const benchRows = [];
datasets.forEach((ds) => {
  const build = timeMs(() => Stack.createMatcher(ds.fps));
  const matcher = build.out;
  PAGES.forEach((page) => {
    const ctx = syntheticPage(ds.fps, page.scripts, 6);
    for (let w = 0; w < 5; w++) matcher.match(ctx); /* warmup */
    const runs = ds.fps.length >= 7500 ? 30 : 60;
    const t0 = performance.now();
    let hits = 0;
    for (let r = 0; r < runs; r++) hits = matcher.match(ctx).length;
    const avg = (performance.now() - t0) / runs;
    benchRows.push({ dataset: ds.label, techs: ds.fps.length, page: page.label, avg, hits });
    console.log('  ' +
      ds.label.padEnd(19) + String(ds.fps.length).padStart(5) + '  ' +
      page.label.padEnd(7) + String(page.scripts).padStart(6) + '  ' +
      build.ms.toFixed(2).padStart(15) + '  ' + avg.toFixed(3).padStart(13) + '  ' +
      String(hits).padStart(4));
  });
});

/* Sanity: the large synthetic set must actually find its planted techs
 * on the large page (the benchmark above would be meaningless if the
 * matcher silently matched nothing). */
{
  const big = syntheticDataset(7500, 42000 + 7500);
  const m = Stack.createMatcher(big);
  const found = m.match(syntheticPage(big, 120, 6));
  check('stress dataset finds its planted techs', found.length >= 6,
    'found ' + found.length);
  const small = Stack.createMatcher(syntheticDataset(500, 42000 + 500));
  const idx = small.index.stats;
  check('index stats are populated', idx.techs === 500 && idx.scriptTokens === 500 &&
    idx.globalKeys === 500, JSON.stringify(idx));
}

section('summary');
console.log('  checks: ' + passed + ' passed, ' + failed + ' failed');
const worst = benchRows.reduce((a, b) => (b.avg > a.avg ? b : a), benchRows[0]);
if (worst) {
  console.log('  slowest match: ' + worst.dataset + ' / ' + worst.page +
    ' page = ' + worst.avg.toFixed(3) + ' ms avg');
}
process.exit(failed > 0 ? 1 : 0);
