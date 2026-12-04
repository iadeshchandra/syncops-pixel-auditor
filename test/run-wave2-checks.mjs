/*
 * SyncOps Pixel Auditor — v3 Wave 2 engine checks (node, no dependencies).
 *
 * Covers Phase B1: the quality.js Wave 2 exports (idConsistency,
 * consentTestDiff, duplicateExplainers, shopifyCheck, signalLossRisk,
 * tagGateway, piiScan, enhancedConversions, jsonLdCheck, FIX_LIBRARY),
 * the detector's additive collectors (jsonLd, dataLayerLog,
 * adBlockSuspected), and the live watcher pair (watcher.js +
 * watch-bridge.js) — functionally in a vm where possible, and by
 * source-shape checks for the event-names-only guarantee.
 *
 * The pre-existing suites are the regression lines and run separately.
 *
 * Run: node test/run-wave2-checks.mjs   (exit code 0 = all passed)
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

const Q = require(join(root, 'quality.js'));
check('quality.js loads with the Wave 2 exports',
  ['idConsistency', 'consentTestDiff', 'duplicateExplainers', 'shopifyCheck',
   'signalLossRisk', 'tagGateway', 'piiScan', 'enhancedConversions', 'jsonLdCheck']
    .every(k => typeof Q[k] === 'function') && !!Q.FIX_LIBRARY);

function auditWith(over) {
  return Object.assign({
    host: 'shop.example', url: 'https://shop.example/', auditedAt: '2026-12-04T00:00:00.000Z',
    tags: [], channels: [], eventParams: [], gaRequests: [], unidentified: [],
    stackCtx: null, limitations: []
  }, over || {});
}
function tag(id, ids, over) {
  return Object.assign({
    id, name: id, category: 'Ad platform', found: true, eventCapable: true,
    ids: ids || [], groups: [], events: [], warnings: [],
    signals: { global: true, script: false, network: false }
  }, over || {});
}

/* ---------- 1. idConsistency ---------- */
section('idConsistency — Funnel Walk steps');
const steps = [
  { label: 'Home', audit: auditWith({ tags: [tag('meta', ['111']), tag('google', ['G-AAA'])] }) },
  { label: 'Product', audit: auditWith({ tags: [tag('meta', ['111']), tag('google', ['G-AAA']), tag('tiktok', ['T1'])] }) },
  { label: 'Checkout', audit: auditWith({ tags: [tag('meta', ['222']), tag('google', ['G-AAA'])] }) }
];
const ic = Q.idConsistency(steps);
const icMeta = ic.find(x => x.sigId === 'meta');
const icGoogle = ic.find(x => x.sigId === 'google');
check('a pixel that changes ID at checkout is flagged inconsistent',
  !!icMeta && icMeta.consistent === false &&
  JSON.stringify(icMeta.perStep.Checkout) === JSON.stringify(['222']),
  JSON.stringify(ic));
check('a stable GA4 ID across steps is consistent',
  !!icGoogle && icGoogle.consistent === true, JSON.stringify(ic));
check('a tag seen in only one step is not reported',
  !ic.some(x => x.sigId === 'tiktok'), JSON.stringify(ic.map(x => x.sigId)));
check('empty/garbage steps never throw and yield []',
  Array.isArray(Q.idConsistency(null)) && Q.idConsistency([null, {}, { audit: null }]).length === 0);

/* ---------- 2. consentTestDiff ---------- */
section('consentTestDiff — reject-all test');
const before = auditWith({ tags: [tag('meta', ['1']), tag('google', ['G-1'])] });
const after = auditWith({ tags: [tag('meta', ['1']), tag('tiktok', ['T'])] });
const cd = Q.consentTestDiff(before, after);
check('kept / stopped / new are computed from fired tags',
  JSON.stringify(cd.keptFiring) === JSON.stringify(['meta']) &&
  JSON.stringify(cd.stoppedFiring) === JSON.stringify(['google']) &&
  JSON.stringify(cd.newAfterReject) === JSON.stringify(['tiktok']), JSON.stringify(cd));
const cd2 = Q.consentTestDiff({ hits: ['meta', 'google'] }, { hits: [{ sigId: 'meta' }] });
check('the plain hits shape (strings or {sigId}) works too',
  JSON.stringify(cd2.keptFiring) === JSON.stringify(['meta']) &&
  JSON.stringify(cd2.stoppedFiring) === JSON.stringify(['google']), JSON.stringify(cd2));
check('null audits yield three empty lists',
  JSON.stringify(Q.consentTestDiff(null, null)) ===
  JSON.stringify({ keptFiring: [], stoppedFiring: [], newAfterReject: [] }));

/* ---------- 3. duplicateExplainers ---------- */
section('duplicateExplainers');
const dupAudit = auditWith({
  tags: [tag('meta', ['111'], {
    warnings: ['Pixel 111 is installed twice — a common cause of double-counted conversions.'],
    signals: { global: true, script: true, network: true }
  })],
  stackCtx: {
    globalsPresent: ['Shopify'], srcs: ['https://www.googletagmanager.com/gtm.js?id=GTM-X'],
    resourceUrls: [], meta: {}, cookieNames: [], domSelectorsPresent: []
  }
});
const de = Q.duplicateExplainers(dupAudit);
check('derived from the installed-twice warning when audit.duplicates is absent',
  de.length === 1 && de[0].sigId === 'meta', JSON.stringify(de));
check('GTM evidence produces the GTM likely-cause',
  de.length === 1 && de[0].likely.some(s => s.includes('via Google Tag Manager')), JSON.stringify(de));
check('a direct script produces the theme/app + GTM classic line',
  de.length === 1 && de[0].likely.some(s => s.includes('theme/app + GTM is the classic double-install')),
  JSON.stringify(de));
check('Shopify context produces the theme/apps/Web Pixels line',
  de.length === 1 && de[0].likely.some(s => s.includes('Web Pixels')), JSON.stringify(de));
check('no line ever asserts certainty (likelihood wording only)',
  de.length === 1 && de[0].likely.every(s => !/definitely|certainly|is the cause|caused by|proves/i.test(s)),
  JSON.stringify(de));
const de2 = Q.duplicateExplainers(auditWith({ duplicates: [{ sigId: 'tiktok' }] }));
check('an explicit audit.duplicates entry is honoured, with the generic fallback line',
  de2.length === 1 && de2[0].sigId === 'tiktok' && de2[0].likely.length >= 1, JSON.stringify(de2));
check('no duplicates anywhere -> empty list',
  Q.duplicateExplainers(auditWith({ tags: [tag('meta', ['1'])] })).length === 0);

/* ---------- 4. shopifyCheck ---------- */
section('shopifyCheck');
const shop = Q.shopifyCheck(auditWith({
  stackCtx: {
    globalsPresent: ['Shopify'], srcs: [],
    resourceUrls: ['https://shop.example/checkouts/c1/web-pixels-manager.js'],
    meta: {}, cookieNames: [], domSelectorsPresent: []
  }
}), [{ id: 'shopify', confidence: 100 }]);
check('profiler match + global -> isShopify, extensibility era, deadline note present',
  shop.isShopify === true && shop.checkoutEra === 'extensibility' &&
  shop.note.includes('26 Aug 2026') && shop.signals.length >= 2, JSON.stringify(shop));
const shop2 = Q.shopifyCheck(auditWith({}), null);
check('no signals -> not Shopify, unknown era, empty note',
  shop2.isShopify === false && shop2.checkoutEra === 'unknown' && shop2.note === '',
  JSON.stringify(shop2));
const shop3 = Q.shopifyCheck(auditWith({
  stackCtx: { globalsPresent: ['Shopify'], srcs: [], resourceUrls: [], meta: {}, cookieNames: [], domSelectorsPresent: [] }
}), []);
check('the Shopify global alone is enough to identify the store',
  shop3.isShopify === true && shop3.checkoutEra === 'unknown', JSON.stringify(shop3));

/* ---------- 5. signalLossRisk ---------- */
section('signalLossRisk');
const RANGE = 'Industry measurements put browser-only signal loss at roughly 30–50% (Safari/iOS restrictions and ad blockers). This is a range for setups like this — not a measurement of this store.';
const slr = Q.signalLossRisk(auditWith({}),
  { present: false, states: { ad_storage: 'unset', analytics_storage: 'unset', ad_user_data: 'unset', ad_personalization: 'unset' } },
  [{ sigId: 'meta', event: 'Purchase', hasEventId: false }]);
check('rangeText is the exact approved wording', slr.rangeText === RANGE);
check('no-event_id + no consent signals + browser-only -> higher',
  slr.level === 'higher' &&
  slr.factors.find(f => f.label.startsWith('No event_id')).present === true &&
  slr.factors.find(f => f.label.startsWith('No Consent Mode')).present === true &&
  slr.factors.find(f => f.label.startsWith('Browser-only')).present === true,
  JSON.stringify(slr));
check('denied/unset factor is not double-counted when there are no signals at all',
  slr.factors.find(f => f.label.startsWith('Consent defaults')).present === false,
  JSON.stringify(slr.factors));
const slr2 = Q.signalLossRisk(auditWith({}),
  { present: true, states: { ad_storage: 'granted', analytics_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' } },
  [{ sigId: 'meta', event: 'Purchase', hasEventId: true }]);
check('healthy consent + dedup ready -> only the browser-only factor remains, level typical',
  slr2.level === 'typical' && slr2.factors.filter(f => f.present).length === 1,
  JSON.stringify(slr2));
check('null consent/dedup never throw',
  !!Q.signalLossRisk(null, null, null) && Q.signalLossRisk(null, null, null).rangeText === RANGE);

/* ---------- 6. tagGateway ---------- */
section('tagGateway');
const gw = Q.tagGateway(auditWith({
  stackCtx: { globalsPresent: [], srcs: ['https://tags.example.com/gtm.js?id=GTM-X'], resourceUrls: [], meta: {}, cookieNames: [], domSelectorsPresent: [] }
}));
check('gtm.js served from a first-party host -> detected with the host as evidence',
  gw.detected === true && JSON.stringify(gw.evidence) === JSON.stringify(['tags.example.com']),
  JSON.stringify(gw));
const gw2 = Q.tagGateway(auditWith({
  stackCtx: { globalsPresent: [], srcs: ['https://www.googletagmanager.com/gtm.js?id=GTM-X', 'https://www.google-analytics.com/analytics.js'], resourceUrls: [], meta: {}, cookieNames: [], domSelectorsPresent: [] }
}));
check('Google hosts are not flagged', gw2.detected === false && gw2.evidence.length === 0,
  JSON.stringify(gw2));
check('no stackCtx -> not detected, no throw',
  Q.tagGateway(auditWith({})).detected === false);

/* ---------- 7. piiScan ---------- */
section('piiScan — field names and kinds only');
const pii = Q.piiScan(auditWith({
  eventParams: [
    { sigId: 'meta', event: 'Purchase', params: {
      value: 42, currency: 'USD',
      user_email: 'buyer@example.com',
      note: 'call +880 1712-345678 please',
      order_ref: 'ORD-998877'
    } },
    { sigId: 'google', event: 'Purchase', params: { value: 10, currency: 'USD', transaction_id: 'T1' } }
  ]
}));
check('email in a value is found, by field name + kind',
  pii.some(p => p.sigId === 'meta' && p.field === 'user_email' && p.kind === 'email'), JSON.stringify(pii));
check('a phone-shaped string is found as phone',
  pii.some(p => p.field === 'note' && p.kind === 'phone'), JSON.stringify(pii));
check('the output never contains the matched values themselves',
  !JSON.stringify(pii).includes('buyer@example.com') && !JSON.stringify(pii).includes('1712'),
  JSON.stringify(pii));
check('clean params produce no findings (order refs and short ids are not PII)',
  pii.filter(p => p.sigId === 'google').length === 0 &&
  !pii.some(p => p.field === 'order_ref'), JSON.stringify(pii));

/* ---------- 8. enhancedConversions ---------- */
section('enhancedConversions');
const ec = Q.enhancedConversions(auditWith({
  eventParams: [{ sigId: 'google', event: 'Purchase', params: { user_data: { em: 'hash', ph: 'hash' } } }]
}));
check('user_data with hashed em/ph -> seen, with evidence naming the parameters',
  ec.seen === true && ec.evidence.some(s => s.includes('user_data')) &&
  ec.evidence.every(s => !s.includes('hash')), JSON.stringify(ec));
const ec2 = Q.enhancedConversions(auditWith({
  gaRequests: ['https://www.google-analytics.com/g/collect?v=2&en=purchase&em.1=abc']
}));
check('an em parameter on a GA request counts as evidence', ec2.seen === true, JSON.stringify(ec2));
check('nothing user-data-shaped -> seen:false, empty evidence',
  Q.enhancedConversions(auditWith({
    eventParams: [{ sigId: 'meta', event: 'Purchase', params: { value: 1, currency: 'USD' } }]
  })).seen === false);

/* ---------- 9. jsonLdCheck ---------- */
section('jsonLdCheck');
const jl = Q.jsonLdCheck(auditWith({
  jsonLd: {
    types: ['Product'],
    entries: [{ type: 'Product', has: { name: true, offers: true, price: true, priceCurrency: false, availability: true } }]
  }
}));
check('missing priceCurrency is reported by field name',
  jl.products.length === 1 && JSON.stringify(jl.products[0].missing) === JSON.stringify(['priceCurrency']),
  JSON.stringify(jl));
const jl2 = Q.jsonLdCheck(auditWith({
  jsonLd: { types: ['Product'], entries: [{ type: 'Product', has: { name: false, offers: false, price: false, priceCurrency: false, availability: false } }] }
}));
check('no offers -> missing is name + offers (inner fields not double-reported)',
  JSON.stringify(jl2.products[0].missing) === JSON.stringify(['name', 'offers']), JSON.stringify(jl2));
const jl3 = Q.jsonLdCheck(auditWith({}));
check('no JSON-LD at all -> no products, with the invisible-to-AI-shopping note',
  jl3.products.length === 0 && jl3.note.includes('No Product JSON-LD'), JSON.stringify(jl3));
const jl4 = Q.jsonLdCheck(auditWith({
  jsonLd: { types: ['Product'], entries: [{ type: 'Product', has: { name: true, offers: true, price: true, priceCurrency: true, availability: true } }] }
}));
check('a complete product -> empty missing list', jl4.products[0].missing.length === 0, JSON.stringify(jl4));

/* ---------- 10. FIX_LIBRARY coverage ---------- */
section('FIX_LIBRARY — covers every code the validator can emit');
const harvested = new Set();
[
  auditWith({ eventParams: [{ sigId: 'google', event: 'Purchase', params: {} }] }),
  auditWith({ eventParams: [{ sigId: 'google', event: 'Purchase', params: { value: 0, currency: 'USD', transaction_id: 'T', __itemsCount: 1 } }] }),
  auditWith({ eventParams: [{ sigId: 'meta', event: 'Purchase', params: {} }] }),
  auditWith({ eventParams: [{ sigId: 'google', event: 'AddToCart', params: {} }] })
].forEach(a => Q.validatePayloads(a).forEach(i => harvested.add(i.code)));
check('the harvest actually exercised the validator (sanity)',
  harvested.has('MISSING_VALUE') && harvested.has('ZERO_VALUE') && harvested.has('MISSING_TXN'),
  JSON.stringify([...harvested]));
check('every harvested code has a FIX_LIBRARY entry',
  [...harvested].every(c => !!Q.FIX_LIBRARY[c]), JSON.stringify([...harvested]));
check('the three non-validator keys exist: DUPLICATE, CONSENT_ABSENT, FIRED_WHILE_DENIED',
  ['DUPLICATE', 'CONSENT_ABSENT', 'FIRED_WHILE_DENIED'].every(k => !!Q.FIX_LIBRARY[k]));
check('every entry has a title and 3–5 short steps',
  Object.values(Q.FIX_LIBRARY).every(f =>
    typeof f.title === 'string' && f.title.length > 0 &&
    Array.isArray(f.steps) && f.steps.length >= 3 && f.steps.length <= 5 &&
    f.steps.every(s => typeof s === 'string' && s.length > 0)),
  JSON.stringify(Object.keys(Q.FIX_LIBRARY)));

/* ---------- 11. malformed audits never throw ---------- */
section('robustness — garbage in, no throw');
let threw = null;
try {
  [null, undefined, {}, { tags: 'x' }, { eventParams: [null, { params: null }] }, { stackCtx: { srcs: [null, 5] } }]
    .forEach(a => {
      Q.idConsistency(a); Q.consentTestDiff(a, a); Q.duplicateExplainers(a);
      Q.shopifyCheck(a, a); Q.signalLossRisk(a, a, a); Q.tagGateway(a);
      Q.piiScan(a); Q.enhancedConversions(a); Q.jsonLdCheck(a);
    });
} catch (e) { threw = e; }
check('all Wave 2 quality functions survive malformed audits', threw === null, threw && threw.message);

/* ---------- 12. detector additions in a vm ---------- */
section('detector v3 additions — jsonLd / dataLayerLog / adBlockSuspected');
const signaturesSrc = readFileSync(join(root, 'signatures.js'), 'utf8');
const detectorSrc = readFileSync(join(root, 'detector.js'), 'utf8');

function runDetectorPage(opts) {
  const scriptEls = opts.scriptEls;
  const sandbox = { console, URL };
  sandbox.window = sandbox;
  const body = {
    children: [],
    appendChild(el) { el.parentNode = body; body.children.push(el); },
    removeChild(el) {
      body.children = body.children.filter(c => c !== el);
      if (el.parentNode === body) el.parentNode = null;
    }
  };
  sandbox.document = {
    getElementsByTagName: t => (t === 'script' ? scriptEls : []),
    scripts: scriptEls,
    body,
    createElement: opts.createElement || undefined,
    querySelector: () => null,
    cookie: ''
  };
  if (opts.noCreateElement) delete sandbox.document.createElement;
  sandbox.location = { hostname: 'fixture.local', href: 'https://fixture.local/', origin: 'https://fixture.local' };
  sandbox.dataLayer = opts.dataLayer;
  if (opts.getComputedStyle) sandbox.getComputedStyle = opts.getComputedStyle;
  vm.createContext(sandbox);
  vm.runInContext(signaturesSrc, sandbox, { filename: 'signatures.js' });
  vm.runInContext(detectorSrc, sandbox, { filename: 'detector.js' });
  return sandbox.__SYNCOPS_AUDIT_RESULT__;
}
function baitEl(height) {
  return { className: '', style: {}, offsetHeight: height, parentNode: null };
}
const productLd = JSON.stringify({
  '@type': 'Product', name: 'Trail Shoe',
  offers: { '@type': 'Offer', price: '59.00', availability: 'https://schema.org/InStock' }
});
const graphLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: 'Page' },
    { '@type': 'Product', name: 'Full Shoe', offers: { price: 10, priceCurrency: 'USD', availability: 'InStock' } }
  ]
});
const det = runDetectorPage({
  scriptEls: [
    { src: 'https://fixture.local/app.js' },
    { type: 'application/ld+json', textContent: productLd },
    { type: 'application/ld+json', textContent: graphLd },
    { type: 'application/ld+json', textContent: '{not json' }
  ],
  dataLayer: [
    { event: 'gtm.js' },
    { event: 'purchase', ecommerce: { purchase: { actionField: { id: 'T1' } } } },
    ['event', 'add_to_cart', { value: 5 }]
  ],
  createElement: () => baitEl(24),
  getComputedStyle: () => ({ display: 'block', visibility: 'visible' })
});
check('no detector error', !det.error, det.error);
check('jsonLd types collect Product (malformed block skipped)',
  !!det.jsonLd && det.jsonLd.types.includes('Product'), JSON.stringify(det.jsonLd));
const prodEntries = (det.jsonLd && det.jsonLd.entries) || [];
check('both Product entries found (direct + inside @graph)', prodEntries.length === 2,
  JSON.stringify(prodEntries));
check('the product missing priceCurrency reports has.priceCurrency false, price true',
  prodEntries.some(e => e.has.price === true && e.has.priceCurrency === false &&
    e.has.name === true && e.has.offers === true && e.has.availability === true),
  JSON.stringify(prodEntries));
check('the complete @graph product reports every field present',
  prodEntries.some(e => e.has.name && e.has.offers && e.has.price && e.has.priceCurrency && e.has.availability),
  JSON.stringify(prodEntries));
check('jsonLdCheck consumes the detector output end-to-end',
  Q.jsonLdCheck(det).products.some(p => JSON.stringify(p.missing) === JSON.stringify(['priceCurrency'])),
  JSON.stringify(Q.jsonLdCheck(det)));
check('dataLayerLog snapshots event names + ecommerce flags, in order',
  JSON.stringify(det.dataLayerLog) === JSON.stringify([
    { event: 'gtm.js', ecommerce: false },
    { event: 'purchase', ecommerce: true },
    { event: 'add_to_cart', ecommerce: false }
  ]), JSON.stringify(det.dataLayerLog));
check('visible bait element -> adBlockSuspected false', det.adBlockSuspected === false,
  String(det.adBlockSuspected));

const detBlocked = runDetectorPage({
  scriptEls: [], dataLayer: [],
  createElement: () => baitEl(0),
  getComputedStyle: () => ({ display: 'block', visibility: 'visible' })
});
check('zero-height bait element -> adBlockSuspected true', detBlocked.adBlockSuspected === true);
const detNoDom = runDetectorPage({ scriptEls: [], dataLayer: [], noCreateElement: true });
check('no createElement on the page -> adBlockSuspected null (unknown, never guessed)',
  detNoDom.adBlockSuspected === null, String(detNoDom.adBlockSuspected));
check('absent dataLayer / JSON-LD -> empty shapes, not errors',
  Array.isArray(detNoDom.dataLayerLog) && detNoDom.dataLayerLog.length === 0 &&
  !!detNoDom.jsonLd && detNoDom.jsonLd.entries.length === 0 && detNoDom.jsonLd.types.length === 0);

/* ---------- 13. watcher + bridge ---------- */
section('watcher.js — live events, names only');
const watcherSrc = readFileSync(join(root, 'watcher.js'), 'utf8');
const bridgeSrc = readFileSync(join(root, 'watch-bridge.js'), 'utf8');
check('watcher source carries no payload keys and no network APIs (event names only)',
  !/params/.test(watcherSrc) && !/fetch\s*\(|XMLHttpRequest|WebSocket/.test(watcherSrc));
check('watcher is idempotent and self-limiting (guard, stop flag, 300 cap, 10 min)',
  watcherSrc.includes('__syncopsWatching') && watcherSrc.includes('__syncopsWatchStop') &&
  watcherSrc.includes('300') && watcherSrc.includes('10 * 60 * 1000'));
check('bridge validates marker, sources, name length and timestamp before storing',
  bridgeSrc.includes('__syncopsLive') && bridgeSrc.includes('pa_live_events') &&
  bridgeSrc.includes('chrome.storage.session') && bridgeSrc.includes('event.source !== window'));

const postedMsgs = [];
const wSandbox = { console };
wSandbox.window = wSandbox;
wSandbox.location = { origin: 'https://fixture.local', hostname: 'fixture.local', href: 'https://fixture.local/' };
wSandbox.dataLayer = [];
wSandbox.fbq = { queue: [['init', '111'], ['track', 'Purchase', { value: 1 }]] };
wSandbox.postMessage = msg => postedMsgs.push(msg);
wSandbox.setInterval = setInterval;
wSandbox.clearInterval = clearInterval;
vm.createContext(wSandbox);
vm.runInContext(watcherSrc, wSandbox, { filename: 'watcher.js' });
check('the pre-existing fbq Purchase is posted at watch start',
  postedMsgs.some(m => m.__syncopsLive === true && m.ev.source === 'fbq' && m.ev.event === 'Purchase'),
  JSON.stringify(postedMsgs));
wSandbox.dataLayer.push({ event: 'add_to_cart', value: 99, currency: 'USD' });
const atc = postedMsgs.filter(m => m.ev && m.ev.event === 'add_to_cart');
check('a dataLayer push after load is posted live via the wrapped push',
  atc.length === 1 && atc[0].ev.source === 'dataLayer', JSON.stringify(postedMsgs));
check('posted records carry exactly {source, event, t} — no payload keys ride along',
  postedMsgs.every(m => JSON.stringify(Object.keys(m.ev).sort()) === JSON.stringify(['event', 'source', 't'])),
  JSON.stringify(postedMsgs));
vm.runInContext(watcherSrc, wSandbox, { filename: 'watcher.js' }); /* second injection: no-op */
wSandbox.dataLayer.push({ event: 'view_item' });
check('double injection does not double-post',
  postedMsgs.filter(m => m.ev.event === 'view_item').length === 1, JSON.stringify(postedMsgs));
wSandbox.__syncopsWatchStop = true;
wSandbox.dataLayer.push({ event: 'purchase' });
check('the stop flag ends posting',
  !postedMsgs.some(m => m.ev.event === 'purchase'), JSON.stringify(postedMsgs));

section('watch-bridge.js — validated relay into session storage');
const store = {};
const bSandbox = { console };
bSandbox.window = bSandbox;
bSandbox.location = { origin: 'https://fixture.local', hostname: 'fixture.local' };
bSandbox.__handlers = [];
bSandbox.addEventListener = (type, fn) => { if (type === 'message') bSandbox.__handlers.push(fn); };
bSandbox.chrome = {
  storage: {
    session: {
      get(keys, cb) {
        const out = {};
        keys.forEach(k => { if (store[k] !== undefined) out[k] = store[k]; });
        cb(out);
      },
      set(obj, cb) { Object.assign(store, obj); if (cb) cb(); }
    }
  }
};
vm.createContext(bSandbox);
vm.runInContext(bridgeSrc, bSandbox, { filename: 'watch-bridge.js' });
/* Dispatch from INSIDE the vm so `event.source` is the realm's own
 * window object — the identity the bridge checks for. */
function fireBridge(data, origin) {
  const code = '__handlers[0]({ source: window, origin: ' +
    JSON.stringify(origin || 'https://fixture.local') +
    ', data: ' + JSON.stringify(data) + ' })';
  vm.runInContext(code, bSandbox);
}
fireBridge({ __syncopsLive: true, ev: { source: 'fbq', event: 'Purchase', t: 123 } });
check('a well-formed live event is stored',
  Array.isArray(store.pa_live_events) && store.pa_live_events.length === 1 &&
  store.pa_live_events[0].event === 'Purchase', JSON.stringify(store));
fireBridge({ __syncopsLive: true, ev: { source: 'evil', event: 'X', t: 1 } });
fireBridge({ __syncopsLive: true, ev: { source: 'fbq', event: 'x'.repeat(81), t: 1 } });
fireBridge({ __syncopsLive: true, ev: { source: 'fbq', event: 'Ok', t: 'soon' } });
fireBridge({ __syncopsLive: true, ev: { source: 'fbq', event: 'Ok', t: 5 } }, 'https://other.example');
fireBridge({ __syncopsAudit: true, result: {} });
check('bad source / overlong name / non-numeric t / foreign origin / wrong marker are all rejected',
  store.pa_live_events.length === 1, JSON.stringify(store.pa_live_events));

/* ---------- summary ---------- */
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
