/*
 * SyncOps Pixel Auditor — v3 Phase A1 checks (node, no dependencies).
 *
 * Covers the profiler wiring in detector.js: when stack-data.js is
 * injected before detector.js, the audit result carries `stackCtx` — the
 * signal bundle SyncOpsStack.match(ctx) consumes — collected with probes
 * built from the dataset itself. When the dataset is absent, stackCtx is
 * null and the audit is byte-identical to v2.1 behaviour.
 *
 * The pre-existing suites (run-checks.mjs, run-quality-checks.mjs) are
 * the regression lines and are run separately — this file never
 * replaces them.
 *
 * Run: node test/run-stack-checks.mjs   (exit code 0 = all passed)
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  PASS  ' + name); }
  else { failed++; console.log('  FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}
function section(t) { console.log('\n' + t); }

/* ---------- the shipped dataset + matcher, loaded the node way ---------- */
section('dataset + matcher load');
const stackDataMod = require(join(root, 'stack-data.js'));
const Stack = require(join(root, 'stack-matcher.js'));
const STACK = stackDataMod.STACK;
check('stack-data.js loads and exposes the STACK array', Array.isArray(STACK) && STACK.length > 200,
  STACK && String(STACK.length));
check('stack-matcher.js loads with buildIndex + match',
  !!Stack && typeof Stack.buildIndex === 'function' && typeof Stack.match === 'function');
const index = Stack.buildIndex(STACK);

/* Probe-list sizes, computed from the dataset the same way the detector
 * computes them — the boundedness checks below assert against these. */
const uniqGlobals = new Set(), uniqMeta = new Set(), uniqDom = new Set();
STACK.forEach(fp => {
  (fp.signals.globals || []).forEach(g => uniqGlobals.add(g));
  Object.keys(fp.signals.meta || {}).forEach(n => uniqMeta.add(n));
  (fp.signals.dom || []).forEach(s => uniqDom.add(s));
});
console.log(`  dataset probes: ${uniqGlobals.size} globals, ${uniqMeta.size} meta names, ${uniqDom.size} dom selectors`);

/* ---------- a synthetic page in a vm ---------- */
const signaturesSrc = readFileSync(join(root, 'signatures.js'), 'utf8');
const stackDataSrc = readFileSync(join(root, 'stack-data.js'), 'utf8');
const detectorSrc = readFileSync(join(root, 'detector.js'), 'utf8');

/*
 * Build a fake page. opts:
 *   srcs               script src URLs (also the detector's script signal)
 *   inline             inline script bodies, run before any library file
 *   meta               { name: content } served by meta querySelectors
 *   presentSelectors   dom selectors querySelector "finds"
 *   throwingSelectors  dom selectors querySelector throws on (bad dataset)
 *   cookie             document.cookie string
 *   resources          performance resource entries
 *   withDataset        inject stack-data.js before detector.js
 *   doctor             fn(sandbox) run after the dataset loads (tampering)
 * Returns { result, querySelectorCalls }.
 */
function runPage(opts) {
  const scriptEls = (opts.srcs || []).map(src => ({ src }));
  let qsCalls = 0;
  const sandbox = { console, URL };
  sandbox.window = sandbox;
  sandbox.document = {
    getElementsByTagName: tag => (tag === 'script' ? scriptEls : []),
    scripts: scriptEls,
    cookie: opts.cookie || '',
    querySelector(sel) {
      qsCalls++;
      if ((opts.throwingSelectors || []).includes(sel)) {
        throw new Error("SyntaxError: '" + sel + "' is not a valid selector");
      }
      const mm = String(sel).match(/^meta\[(?:name|property)="([^"]+)"\]$/);
      if (mm) {
        const content = (opts.meta || {})[mm[1]];
        return content
          ? { content, getAttribute: a => (a === 'content' ? content : null) }
          : null;
      }
      return (opts.presentSelectors || []).includes(sel) ? {} : null;
    }
  };
  sandbox.location = { hostname: 'fixture.local', href: 'https://fixture.local/', origin: 'https://fixture.local' };
  if (opts.resources) {
    sandbox.performance = { getEntriesByType: t => (t === 'resource' ? opts.resources : []) };
  }
  vm.createContext(sandbox);
  (opts.inline || []).forEach(code => vm.runInContext(code, sandbox));
  vm.runInContext(signaturesSrc, sandbox, { filename: 'signatures.js' });
  if (opts.withDataset) {
    vm.runInContext(stackDataSrc, sandbox, { filename: 'stack-data.js' });
    if (opts.doctor) opts.doctor(sandbox);
  }
  vm.runInContext(detectorSrc, sandbox, { filename: 'detector.js' });
  return { result: sandbox.__SYNCOPS_AUDIT_RESULT__, querySelectorCalls: qsCalls };
}

/* A Shopify + WordPress page: Shopify global set, a wp-content
 * (WooCommerce) script, a jquery script, a WordPress generator meta,
 * Shopify + WooCommerce cookie names, the .woocommerce DOM marker. */
const PAGE = {
  srcs: [
    'https://cdn.shopify.com/s/files/1/0000/0001/theme.js',
    'https://fixture.local/wp-content/plugins/woocommerce/assets/js/frontend/woocommerce.min.js',
    'https://fixture.local/assets/jquery.min.js'
  ],
  inline: [
    'window.Shopify = { shop: "fixture.myshopify.com" };' +
    'window.jQuery = function () {};' +
    'window.jQuery.fn = { jquery: "3.7.1" };'
  ],
  meta: { generator: 'WordPress 6.4.2' },
  presentSelectors: ['.woocommerce'],
  cookie: '_shopify_y=abc123; wp_woocommerce_session_9f2c=zzz999',
  resources: [{ name: 'https://cdn.shopify.com/s/files/1/0000/0001/theme.js', initiatorType: 'script' }]
};

/* ---------- 1. dataset present: stackCtx is collected ---------- */
section('stackCtx collection — Shopify + WordPress page, dataset injected');
const withData = runPage({ ...PAGE, withDataset: true });
const r = withData.result;
check('no detector error', !r.error, r.error);
check('stackCtx is present', !!r.stackCtx && typeof r.stackCtx === 'object');
const ctx = r.stackCtx || {};
check('globalsPresent includes Shopify and jQuery',
  Array.isArray(ctx.globalsPresent) && ctx.globalsPresent.includes('Shopify') && ctx.globalsPresent.includes('jQuery'),
  JSON.stringify(ctx.globalsPresent));
check('globalsPresent is bounded by the dataset probe list',
  Array.isArray(ctx.globalsPresent) && ctx.globalsPresent.length <= uniqGlobals.size,
  ctx.globalsPresent && String(ctx.globalsPresent.length));
check('globalValues captures the jQuery version carrier (fn.jquery)',
  ctx.globalValues && ctx.globalValues.jQuery === '3.7.1', JSON.stringify(ctx.globalValues));
check('meta carries the generator content',
  !!ctx.meta && typeof ctx.meta.generator === 'string' && ctx.meta.generator.includes('WordPress'),
  JSON.stringify(ctx.meta));
check('cookieNames holds names only — no values leak',
  Array.isArray(ctx.cookieNames) && ctx.cookieNames.includes('_shopify_y') &&
  ctx.cookieNames.some(n => n.indexOf('wp_woocommerce_session_') === 0) &&
  !ctx.cookieNames.some(n => n.includes('abc123') || n.includes('zzz999')),
  JSON.stringify(ctx.cookieNames));
check('srcs + resourceUrls are the arrays the detector already collected',
  Array.isArray(ctx.srcs) && ctx.srcs.length === 3 && Array.isArray(ctx.resourceUrls) && ctx.resourceUrls.length === 1,
  JSON.stringify({ srcs: ctx.srcs, resourceUrls: ctx.resourceUrls }));
check('domSelectorsPresent includes the .woocommerce marker',
  Array.isArray(ctx.domSelectorsPresent) && ctx.domSelectorsPresent.includes('.woocommerce'),
  JSON.stringify(ctx.domSelectorsPresent));
check('DOM probing is bounded: one querySelector per unique selector + per meta name (x2 attr forms max)',
  withData.querySelectorCalls <= uniqDom.size + uniqMeta.size * 2,
  `calls=${withData.querySelectorCalls} budget=${uniqDom.size + uniqMeta.size * 2}`);

/* ---------- 2. the matcher consumes stackCtx ---------- */
section('SyncOpsStack.match(stackCtx)');
const hits = Stack.match(ctx, index);
const hitIds = hits.map(h => h.id);
check('shopify detected', hitIds.includes('shopify'), JSON.stringify(hitIds));
check('wordpress detected', hitIds.includes('wordpress'), JSON.stringify(hitIds));
const shopify = hits.find(h => h.id === 'shopify');
check('shopify carries evidence strings',
  !!shopify && Array.isArray(shopify.evidence) && shopify.evidence.length > 0 &&
  shopify.evidence.some(e => typeof e === 'string' && e.length > 0),
  shopify && JSON.stringify(shopify.evidence));
const wp = hits.find(h => h.id === 'wordpress');
check('wordpress carries evidence (script and/or meta)',
  !!wp && wp.evidence.some(e => e.indexOf('script:') === 0 || e.indexOf('meta ') === 0),
  wp && JSON.stringify(wp.evidence));
const jq = hits.find(h => h.id === 'jquery');
check('jquery detected and its version extracted from globalValues',
  !!jq && jq.version === '3.7.1', jq && JSON.stringify(jq));

/* ---------- 3. dataset absent: stackCtx null, audit unchanged ---------- */
section('no dataset — v2.1 behaviour preserved exactly');
const noData = runPage({ ...PAGE, withDataset: false });
check('no detector error', !noData.result.error, noData.result.error);
check('stackCtx is null', noData.result.stackCtx === null, JSON.stringify(noData.result.stackCtx));
function strip(res) {
  const c = { ...res };
  delete c.stackCtx;
  delete c.auditedAt;
  return JSON.stringify(c);
}
check('the rest of the audit is identical with and without the dataset',
  strip(withData.result) === strip(noData.result));

/* ---------- 4. a malformed dataset entry can never break the audit ---------- */
section('doctored dataset — invalid DOM selectors');
const BAD_SEL = 'div >>> not-a-selector';
const doctored = runPage({
  ...PAGE,
  withDataset: true,
  throwingSelectors: [BAD_SEL],
  doctor(sb) {
    sb.SyncOpsStackData.STACK.push({
      id: 'doctored-bad', name: 'Doctored Bad', category: 'Test',
      signals: { globals: [], scriptPatterns: [], resourceHosts: [], meta: {}, cookies: [], dom: [BAD_SEL] },
      confidence: { dom: 100 }
    });
  }
});
check('audit survives an invalid selector in the dataset', !doctored.result.error, doctored.result.error);
check('stackCtx is still collected (not degraded to null)',
  !!doctored.result.stackCtx && typeof doctored.result.stackCtx === 'object');
check('the invalid selector is simply absent from domSelectorsPresent',
  !!doctored.result.stackCtx && !doctored.result.stackCtx.domSelectorsPresent.includes(BAD_SEL));
check('matching still works on the doctored page',
  Stack.match(doctored.result.stackCtx, Stack.buildIndex(require(join(root, 'stack-data.js')).STACK.concat([{
    id: 'doctored-bad', name: 'Doctored Bad', category: 'Test',
    signals: { globals: [], scriptPatterns: [], resourceHosts: [], meta: {}, cookies: [], dom: [BAD_SEL] },
    confidence: { dom: 100 }
  }]))).some(h => h.id === 'shopify'));

/* ---------- summary ---------- */
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
