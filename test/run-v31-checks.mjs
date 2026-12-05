/*
 * Pixel Lens by SyncOps — v3.1 engine checks (node, no dependencies).
 *
 * Covers the "present but blocked" third state:
 *   - quality.js blockedTags / blockedSummary (pure, over hand-built
 *     audits, plus a vm pass where signatures.js is loaded alongside
 *     so the evidence enrichment path is exercised), and
 *   - detector.js's additive per-tag `scriptUrls` field, proven
 *     end-to-end in a vm page whose fbevents.js loader sits in the DOM
 *     while the library never runs.
 *
 * The detector shape this is built on (verified in detector.js):
 * signals.script is matched against real <script> elements in the DOM,
 * signals.network against the page's resource log — so DOM presence
 * and resource presence are already distinguishable, and `found` is
 * TRUE for the canonical blocked tag (the loader alone is a signal).
 * blockedTags therefore keys off the signals, never `found`.
 *
 * The pre-existing suites are the regression lines and run separately.
 *
 * Run: node test/run-v31-checks.mjs   (exit code 0 = all passed)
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

const REASON = 'Script is on the page but the tag never ran — likely blocked (ad blocker / consent hold) or failed to load.';
const FBEVENTS = 'https://connect.facebook.net/en_US/fbevents.js';

const Q = require(join(root, 'quality.js'));
check('quality.js loads with the v3.1 exports',
  typeof Q.blockedTags === 'function' && typeof Q.blockedSummary === 'function');

function auditWith(over) {
  return Object.assign({
    host: 'shop.example', url: 'https://shop.example/', auditedAt: '2026-12-04T00:00:00.000Z',
    tags: [], channels: [], eventParams: [], gaRequests: [], unidentified: [],
    gtm: { containers: [], dataLayerPresent: false }, dataLayerLog: [],
    stackCtx: null, limitations: []
  }, over || {});
}
function tag(id, over) {
  return Object.assign({
    id, name: id, category: 'Ad platform', identifier: id, found: false,
    signals: { global: false, script: false, network: false },
    scriptUrls: [], groups: [], ids: [], events: [], warnings: [], eventCapable: true
  }, over || {});
}
/* The canonical blocked shape. Note found: true — the detector counts
 * the loader script itself as presence, so this is what a real blocked
 * audit actually looks like. */
function blockedMeta(over) {
  return tag('meta', Object.assign({
    name: 'Meta', found: true,
    signals: { global: false, script: true, network: false },
    scriptUrls: [FBEVENTS]
  }, over || {}));
}

/* ---------- 1. the canonical blocked tag ---------- */
section('blockedTags — loader in the page, tag never ran');
const b1 = Q.blockedTags(auditWith({ tags: [blockedMeta()] }));
check('fixture 1: meta flagged exactly once', b1.length === 1 && b1[0].sigId === 'meta',
  JSON.stringify(b1.map(x => x.sigId)));
check('fixture 1: name carried from the tag', b1.length === 1 && b1[0].name === 'Meta');
check('fixture 1: confidence is likely, never certain',
  b1.length === 1 && b1[0].confidence === 'likely');
check('fixture 1: reason is the exact shared wording',
  b1.length === 1 && b1[0].reason === REASON, b1.length && b1[0].reason);
check('fixture 1: evidence names the loader URL actually seen',
  b1.length === 1 && b1[0].evidence.some(e => e.indexOf(FBEVENTS) >= 0 && /is in the page/.test(e)),
  b1.length && JSON.stringify(b1[0].evidence));
check('fixture 1: evidence covers global + network absence',
  b1.length === 1 && b1[0].evidence.length >= 3 &&
  b1[0].evidence.some(e => /global/.test(e)) &&
  b1[0].evidence.some(e => /resource log/.test(e)));

/* ---------- 2. a working tag is not flagged ---------- */
section('blockedTags — tags that ran stay unflagged');
const working = tag('meta', {
  name: 'Meta', found: true,
  signals: { global: true, script: true, network: true },
  scriptUrls: [FBEVENTS], ids: ['123456'], events: ['PageView']
});
check('fixture 2: fully found meta → not flagged',
  Q.blockedTags(auditWith({ tags: [working] })).length === 0);
const beaconOnly = tag('meta', {
  name: 'Meta', found: true,
  signals: { global: false, script: true, network: true },
  scriptUrls: [FBEVENTS], ids: ['123456']
});
check('fixture 4: resource evidence (global still false) → not flagged — it ran',
  Q.blockedTags(auditWith({ tags: [beaconOnly] })).length === 0);
const configured = blockedMeta({ ids: ['123456'] });
check('an ID was captured → not flagged (something configured it)',
  Q.blockedTags(auditWith({ tags: [configured] })).length === 0);
const fired = blockedMeta({ events: ['PageView'] });
check('events were observed → not flagged',
  Q.blockedTags(auditWith({ tags: [fired] })).length === 0);

/* ---------- 3. a simply-missing tag is not flagged ---------- */
section('blockedTags — missing is missing, not blocked');
const absent = tag('tiktok', { name: 'TikTok', found: false });
check('fixture 3: all signals false → not flagged',
  Q.blockedTags(auditWith({ tags: [absent] })).length === 0);
const gtmDelivered = tag('meta', {
  name: 'Meta', found: true,
  signals: { global: true, script: false, network: true }, ids: ['123456']
});
check('tag-manager-delivered shape (no own loader) → not flagged',
  Q.blockedTags(auditWith({ tags: [gtmDelivered] })).length === 0);

/* ---------- 4. consent-held is the same shape — wording stays shared ---------- */
section('blockedTags — consent-held pattern, honest wording');
/* A consent tool holding the real library produces byte-identical
 * signals to a blocker stopping it. The output must therefore never
 * assert "ad blocker" alone: the reason names blocker, consent hold
 * and failed load together, at 'likely' confidence. */
const held = Q.blockedTags(auditWith({ tags: [blockedMeta()] }));
check('fixture 5: still flagged (the tag did not run, whatever held it)',
  held.length === 1);
check('fixture 5: reason names consent hold alongside blocker and failure',
  held.length === 1 && held[0].reason.indexOf('consent hold') >= 0 &&
  held[0].reason.indexOf('ad blocker') >= 0 && held[0].reason.indexOf('failed to load') >= 0);
check('fixture 5: confidence stays likely',
  held.length === 1 && held[0].confidence === 'likely');

/* ---------- 5. garbage in, empty out ---------- */
section('blockedTags — malformed audits never throw');
let threw = false, g1, g2, g3, g4, g5;
try {
  g1 = Q.blockedTags(null);
  g2 = Q.blockedTags(undefined);
  g3 = Q.blockedTags({});
  g4 = Q.blockedTags({ tags: 'nope' });
  g5 = Q.blockedTags({ tags: [null, {}, { id: 'meta' }, { id: 'meta', signals: null }] });
} catch (e) { threw = true; }
check('fixture 6: null / undefined / {} / wrong types → empty arrays, no throw',
  !threw && [g1, g2, g3, g4, g5].every(a => Array.isArray(a) && a.length === 0));
let sThrew = false, sNull;
try { sNull = Q.blockedSummary(null); } catch (e) { sThrew = true; }
check('blockedSummary(null) → { count: 0, sigIds: [] }',
  !sThrew && sNull && sNull.count === 0 && Array.isArray(sNull.sigIds) && sNull.sigIds.length === 0);
const sum = Q.blockedSummary(auditWith({ tags: [blockedMeta()] }));
check('blockedSummary mirrors blockedTags',
  sum.count === 1 && JSON.stringify(sum.sigIds) === JSON.stringify(['meta']));

/* ---------- 6. GTM: loader present, container never ran ---------- */
section('blockedTags — Google Tag Manager via audit.gtm + dataLayerLog');
const gtmAudit = auditWith({
  gtm: { containers: ['GTM-ABC123'], dataLayerPresent: true },
  dataLayerLog: [{ event: 'pageview', ecommerce: false }]
});
const bg = Q.blockedTags(gtmAudit);
check('container known, no gtm.* lifecycle events → gtm flagged',
  bg.length === 1 && bg[0].sigId === 'gtm' && bg[0].confidence === 'likely' &&
  bg[0].reason === REASON, JSON.stringify(bg.map(x => x.sigId)));
check('gtm evidence names the container',
  bg.length === 1 && bg[0].evidence.some(e => e.indexOf('GTM-ABC123') >= 0));
const gtmRunning = auditWith({
  gtm: { containers: ['GTM-ABC123'], dataLayerPresent: true },
  dataLayerLog: [{ event: 'gtm.js', ecommerce: false }, { event: 'gtm.dom', ecommerce: false }]
});
check('gtm.* lifecycle events present → container ran, not flagged',
  Q.blockedTags(gtmRunning).length === 0);
const gtmLegacy = auditWith({ gtm: { containers: ['GTM-ABC123'], dataLayerPresent: true } });
delete gtmLegacy.dataLayerLog;
check('no dataLayerLog (pre-v3 audit) → GTM not judged',
  Q.blockedTags(gtmLegacy).length === 0);

/* ---------- 7. evidence enrichment when signatures.js is alongside ---------- */
section('blockedTags — evidence enrichment from the signature library');
const signaturesSrc = readFileSync(join(root, 'signatures.js'), 'utf8');
const qualitySrc = readFileSync(join(root, 'quality.js'), 'utf8');
const enrichSandbox = { console };
enrichSandbox.window = enrichSandbox;
vm.createContext(enrichSandbox);
vm.runInContext(signaturesSrc, enrichSandbox, { filename: 'signatures.js' });
vm.runInContext(qualitySrc, enrichSandbox, { filename: 'quality.js' });
const QX = enrichSandbox.SyncOpsQuality;
check('vm: quality.js sees SyncOpsSignatures and still loads',
  !!QX && typeof QX.blockedTags === 'function' && !!enrichSandbox.SyncOpsSignatures);
const bx = QX.blockedTags(auditWith({ tags: [blockedMeta()] }));
check('enriched evidence names the global (fbq)',
  bx.length === 1 && bx[0].evidence.some(e => /fbq/.test(e) && /global/.test(e)),
  bx.length && JSON.stringify(bx[0].evidence));
check('enriched evidence names the endpoints (facebook.com/tr)',
  bx.length === 1 && bx[0].evidence.some(e => e.indexOf('facebook.com/tr') >= 0),
  bx.length && JSON.stringify(bx[0].evidence));

/* ---------- 8. detector end-to-end in a vm page ---------- */
section('detector → blockedTags, end to end');
const detectorSrc = readFileSync(join(root, 'detector.js'), 'utf8');
function runPage(opts) {
  const scriptEls = (opts.srcs || []).map(src => ({ src }));
  const sandbox = { console, URL };
  sandbox.window = sandbox;
  sandbox.document = {
    getElementsByTagName: t => (t === 'script' ? scriptEls : []),
    querySelector: () => null,
    querySelectorAll: () => [],
    cookie: ''
  };
  sandbox.location = { hostname: 'fixture.local', href: 'https://fixture.local/', origin: 'https://fixture.local' };
  if (opts.resources) {
    sandbox.performance = { getEntriesByType: t => (t === 'resource' ? opts.resources : []) };
  }
  if (opts.dataLayer) sandbox.dataLayer = opts.dataLayer;
  vm.createContext(sandbox);
  vm.runInContext(signaturesSrc, sandbox, { filename: 'signatures.js' });
  vm.runInContext(detectorSrc, sandbox, { filename: 'detector.js' });
  return sandbox.__SYNCOPS_AUDIT_RESULT__;
}

const blockedPage = runPage({ srcs: [FBEVENTS], resources: [] });
const metaTag = (blockedPage.tags || []).find(t => t.id === 'meta');
check('e2e: detector ran and produced the meta tag', !!metaTag);
check('e2e: signals are script-only (global/network false)',
  !!metaTag && metaTag.signals.script === true && metaTag.signals.global === false &&
  metaTag.signals.network === false, metaTag && JSON.stringify(metaTag.signals));
check('e2e: found is TRUE for the blocked tag (loader counts as presence)',
  !!metaTag && metaTag.found === true);
check('e2e: scriptUrls names the loader in the page',
  !!metaTag && Array.isArray(metaTag.scriptUrls) && metaTag.scriptUrls.indexOf(FBEVENTS) >= 0,
  metaTag && JSON.stringify(metaTag.scriptUrls));
const e2eBlocked = Q.blockedTags(blockedPage);
check('e2e: blockedTags flags meta on the real detector output',
  e2eBlocked.length === 1 && e2eBlocked[0].sigId === 'meta' &&
  e2eBlocked[0].evidence.some(e => e.indexOf(FBEVENTS) >= 0),
  JSON.stringify(e2eBlocked.map(x => x.sigId)));

const livePage = runPage({
  srcs: [FBEVENTS],
  resources: [{ name: 'https://www.facebook.com/tr?id=123456&ev=PageView', initiatorType: 'img' }]
});
const liveMeta = (livePage.tags || []).find(t => t.id === 'meta');
check('e2e control: beacon in the resource log → network signal true',
  !!liveMeta && liveMeta.signals.network === true, liveMeta && JSON.stringify(liveMeta.signals));
check('e2e control: a tag whose beacon fired is not flagged',
  Q.blockedTags(livePage).filter(x => x.sigId === 'meta').length === 0);

const gtmPage = runPage({ srcs: ['https://www.googletagmanager.com/gtm.js?id=GTM-TEST123'] });
check('e2e: gtm.js loader yields the container ID',
  !!gtmPage.gtm && gtmPage.gtm.containers.indexOf('GTM-TEST123') >= 0,
  gtmPage.gtm && JSON.stringify(gtmPage.gtm.containers));
check('e2e: silent container → gtm flagged',
  Q.blockedTags(gtmPage).some(x => x.sigId === 'gtm'));
const gtmLivePage = runPage({
  srcs: ['https://www.googletagmanager.com/gtm.js?id=GTM-TEST123'],
  dataLayer: [{ event: 'gtm.js', 'gtm.start': 1 }, { event: 'gtm.dom' }]
});
check('e2e control: lifecycle events in the dataLayer → gtm not flagged',
  !Q.blockedTags(gtmLivePage).some(x => x.sigId === 'gtm'));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed === 0 ? 0 : 1);
