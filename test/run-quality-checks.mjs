/*
 * Pixel Lens by SyncOps — v2.1 quality-layer checks (node, no dependencies).
 *
 * Covers quality.js (payload validation, Consent Mode v2 decoding, dedup
 * readiness, the published health-score rubric, before/after diff, CSV/JSON
 * export) and the detector's v2.1 additions (eventParams capture with its
 * size caps, gaRequests collection) end-to-end in a node `vm` against the
 * shipped fixtures plus one synthetic page for the caps.
 *
 * The pre-existing suite (test/run-checks.mjs, 128 checks) is the v2
 * regression line and is run separately — this file never replaces it.
 *
 * Run: node test/run-quality-checks.mjs   (exit code 0 = all passed)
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
check('quality.js loads in node', !!Q && typeof Q.validatePayloads === 'function');

/* ---------- helpers to build audits by hand ---------- */
function auditWith(over) {
  return Object.assign({
    host: 'shop.example', url: 'https://shop.example/', auditedAt: '2026-12-04T00:00:00.000Z',
    tags: [], channels: [], eventParams: [], gaRequests: [], unidentified: [],
    limitations: []
  }, over || {});
}
function codes(issues) { return issues.map(i => i.code).sort(); }
function hasIssue(issues, sigId, code) {
  return issues.some(i => i.sigId === sigId && i.code === code);
}
const GA = 'https://www.google-analytics.com/g/collect?v=2&tid=G-TEST1';

/* ---------- 1. payload validation: GA4 purchase, field by field ---------- */
section('validatePayloads — GA4 purchase (eventParams source)');
let iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'google', event: 'Purchase', params: { currency: 'USD', transaction_id: 'T1', __itemsCount: 2 } }]
}));
check('missing value -> MISSING_VALUE (error)',
  hasIssue(iss, 'google', 'MISSING_VALUE') && iss.find(i => i.code === 'MISSING_VALUE').severity === 'error',
  JSON.stringify(iss));

iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'google', event: 'Purchase', params: { value: 0, currency: 'USD', transaction_id: 'T1', __itemsCount: 1 } }]
}));
check('value 0 -> ZERO_VALUE, and NOT MISSING_VALUE',
  hasIssue(iss, 'google', 'ZERO_VALUE') && !hasIssue(iss, 'google', 'MISSING_VALUE'), JSON.stringify(codes(iss)));

iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'google', event: 'Purchase', params: { value: 10, transaction_id: 'T1', __itemsCount: 1 } }]
}));
check('missing currency -> MISSING_CURRENCY only',
  JSON.stringify(codes(iss)) === JSON.stringify(['MISSING_CURRENCY']), JSON.stringify(codes(iss)));

iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'google', event: 'Purchase', params: { value: 10, currency: 'USD', __itemsCount: 1 } }]
}));
check('missing transaction_id -> MISSING_TXN only',
  JSON.stringify(codes(iss)) === JSON.stringify(['MISSING_TXN']), JSON.stringify(codes(iss)));

iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'google', event: 'Purchase', params: { value: 10, currency: 'USD', transaction_id: 'T1' } }]
}));
check('missing items -> MISSING_ITEMS only',
  JSON.stringify(codes(iss)) === JSON.stringify(['MISSING_ITEMS']), JSON.stringify(codes(iss)));

iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'google', event: 'Purchase', params: { value: 99, currency: 'USD', transaction_id: 'T1', __itemsCount: 3 } }]
}));
check('complete GA4 purchase -> no issues', iss.length === 0, JSON.stringify(iss));

iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'google', event: 'Purchase', params: { value: 99, currency: 'USD', transaction_id: 'T1', items: [{ item_id: 'A' }, { item_id: 'B' }] } }]
}));
check('items as a raw array also satisfies the items rule', iss.length === 0, JSON.stringify(iss));

section('validatePayloads — GA4 purchase (gaRequests source) + merge/dedupe');
iss = Q.validatePayloads(auditWith({
  gaRequests: [GA + '&en=purchase&epn.value=42.5&ep.currency=EUR&ep.transaction_id=T9&pr1=idA~pr42.5']
}));
check('complete purchase parsed from the request URL -> no issues', iss.length === 0, JSON.stringify(iss));

iss = Q.validatePayloads(auditWith({
  gaRequests: [GA + '&en=purchase&epn.value=42.5&ep.currency=EUR&pr1=idA']
}));
check('request purchase without transaction_id -> MISSING_TXN',
  JSON.stringify(codes(iss)) === JSON.stringify(['MISSING_TXN']), JSON.stringify(codes(iss)));

iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'google', event: 'Purchase', params: { value: 10, transaction_id: 'T1', __itemsCount: 1 } }],
  gaRequests: [GA + '&en=purchase&epn.value=10&ep.transaction_id=T1&pr1=idA']
}));
check('same gap in BOTH sources -> exactly one MISSING_CURRENCY (merged, deduped)',
  iss.filter(i => i.code === 'MISSING_CURRENCY').length === 1 && iss.length === 1, JSON.stringify(iss));

section('validatePayloads — GA4 cart/checkout warnings');
iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'google', event: 'AddToCart', params: {} }]
}));
check('add_to_cart with neither value nor items -> 2 warns, no errors',
  iss.length === 2 && iss.every(i => i.severity === 'warn') &&
  hasIssue(iss, 'google', 'MISSING_VALUE') && hasIssue(iss, 'google', 'MISSING_ITEMS'),
  JSON.stringify(iss));
iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'google', event: 'InitiateCheckout', params: { value: 20, __itemsCount: 1 } }]
}));
check('begin_checkout with value + items -> no issues', iss.length === 0, JSON.stringify(iss));

section('validatePayloads — other platforms (conservative map)');
iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'meta', event: 'Purchase', params: { value: 55 } }]
}));
check('Meta purchase missing currency -> MISSING_CURRENCY',
  JSON.stringify(codes(iss)) === JSON.stringify(['MISSING_CURRENCY']), JSON.stringify(codes(iss)));
iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'meta', event: 'Purchase', params: { currency: 'USD' } }]
}));
check('Meta purchase missing value -> MISSING_VALUE',
  JSON.stringify(codes(iss)) === JSON.stringify(['MISSING_VALUE']), JSON.stringify(codes(iss)));
iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'meta', event: 'Purchase', params: { value: 55, currency: 'USD' } }]
}));
check('Meta purchase complete -> no issues', iss.length === 0, JSON.stringify(iss));
iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'tiktok', event: 'Purchase', params: { currency: 'USD' } }]
}));
check('TikTok purchase (CompletePayment) missing value -> MISSING_VALUE',
  hasIssue(iss, 'tiktok', 'MISSING_VALUE'), JSON.stringify(codes(iss)));
iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'snapchat', event: 'Purchase', params: { price: 30, currency: 'USD' } }]
}));
check('Snapchat purchase reads `price` as its value -> no issues', iss.length === 0, JSON.stringify(iss));
iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'snapchat', event: 'Purchase', params: { currency: 'USD' } }]
}));
check('Snapchat purchase without price -> MISSING_VALUE',
  hasIssue(iss, 'snapchat', 'MISSING_VALUE'), JSON.stringify(codes(iss)));
iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'pinterest', event: 'Purchase', params: { value: 30 } }]
}));
check('Pinterest checkout with value only -> no issues (its shape exposes no currency)',
  iss.length === 0, JSON.stringify(iss));
iss = Q.validatePayloads(auditWith({
  eventParams: [{ sigId: 'klaviyo', event: 'Purchase', params: {} }]
}));
check('platform with no defensible rule (Klaviyo) -> nothing emitted, never guessed',
  iss.length === 0, JSON.stringify(iss));

/* ---------- 2. consent decoding ---------- */
section('decodeConsent — gcs vectors');
function consentFor(qs) {
  return Q.decodeConsent(auditWith({ gaRequests: [GA + qs] }));
}
let c = consentFor('&en=page_view&gcs=G111');
check('gcs G111 -> ad granted, analytics granted, present',
  c.present && c.states.ad_storage === 'granted' && c.states.analytics_storage === 'granted' &&
  c.states.ad_user_data === 'unset', JSON.stringify(c.states));
c = consentFor('&en=page_view&gcs=G100');
check('gcs G100 -> both denied',
  c.states.ad_storage === 'denied' && c.states.analytics_storage === 'denied', JSON.stringify(c.states));
/* The two state characters follow the "G1" marker in the fixed order
 * ad_storage, analytics_storage — so in G101 they are '0' then '1'. */
c = consentFor('&en=page_view&gcs=G101');
check('gcs G101 -> ad denied, analytics granted',
  c.states.ad_storage === 'denied' && c.states.analytics_storage === 'granted', JSON.stringify(c.states));
c = consentFor('&en=page_view&gcs=G110');
check('gcs G110 -> ad granted, analytics denied',
  c.states.ad_storage === 'granted' && c.states.analytics_storage === 'denied', JSON.stringify(c.states));

section('decodeConsent — gcd vectors (Consent Mode v2)');
c = consentFor('&en=page_view&gcd=11t1t1t1t1');
check('gcd 11t1t1t1t1 -> all four granted',
  ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization']
    .every(t => c.states[t] === 'granted'), JSON.stringify(c.states));
c = consentFor('&en=page_view&gcd=11p1p1p1p5');
check('gcd 11p1p1p1p5 -> all four denied',
  ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization']
    .every(t => c.states[t] === 'denied'), JSON.stringify(c.states));
c = consentFor('&en=page_view&gcd=11t1p1p1t1');
check('gcd 11t1p1p1t1 -> ad granted, analytics denied, ad_user_data denied, ad_personalization granted',
  c.states.ad_storage === 'granted' && c.states.analytics_storage === 'denied' &&
  c.states.ad_user_data === 'denied' && c.states.ad_personalization === 'granted',
  JSON.stringify(c.states));
c = consentFor('&en=page_view&gcs=G111&gcd=11p1p1p1p5');
check('gcd wins over gcs when both ride the same request (and the disagreement is noted)',
  c.states.ad_storage === 'denied' && c.notes.some(n => n.includes('disagree')), JSON.stringify(c));
c = Q.decodeConsent(auditWith({ gaRequests: [GA + '&en=page_view'] }));
check('no gcs/gcd anywhere -> present:false + the honest note',
  c.present === false && c.notes.includes('No Consent Mode signals seen on this page load'),
  JSON.stringify(c));

section('decodeConsent — gcd 2026 vectors (13 prefix + the full letter set)');
/* The pre-fix decoder required a ^11 prefix and knew only t/p: the most
 * common post-Accept state (…r1r1r1r5) decoded as all-"not seen", and
 * 13… traffic did not decode at all. Every vector below FAILS on the
 * old code. */
function gcdStates(gcd) {
  return Q.decodeConsent(auditWith({ gaRequests: [GA + '&en=page_view&gcd=' + gcd] })).states;
}
function allState(states, v) {
  return ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization']
    .every(t => states[t] === v);
}
check('gcd 13r1r1r1r5 (2026 post-Accept) -> all four granted',
  allState(gcdStates('13r1r1r1r5'), 'granted'), JSON.stringify(gcdStates('13r1r1r1r5')));
check('gcd 11r1r1r1r5 (same letters, 11 prefix) -> all four granted',
  allState(gcdStates('11r1r1r1r5'), 'granted'), JSON.stringify(gcdStates('11r1r1r1r5')));
check('gcd 13p1p1p1p5 -> all four denied',
  allState(gcdStates('13p1p1p1p5'), 'denied'), JSON.stringify(gcdStates('13p1p1p1p5')));
check('gcd 13q1q1q1q5 -> all four denied',
  allState(gcdStates('13q1q1q1q5'), 'denied'), JSON.stringify(gcdStates('13q1q1q1q5')));
check('gcd 13v1v1v1v5 -> all four granted',
  allState(gcdStates('13v1v1v1v5'), 'granted'), JSON.stringify(gcdStates('13v1v1v1v5')));
check('gcd 13u1u1u1u5 -> all four denied',
  allState(gcdStates('13u1u1u1u5'), 'denied'), JSON.stringify(gcdStates('13u1u1u1u5')));
check('gcd 13m1m1m1m5 -> all four denied',
  allState(gcdStates('13m1m1m1m5'), 'denied'), JSON.stringify(gcdStates('13m1m1m1m5')));
check('gcd 13n1n1n1n5 -> all four granted',
  allState(gcdStates('13n1n1n1n5'), 'granted'), JSON.stringify(gcdStates('13n1n1n1n5')));
check('gcd 13l1l1l1l5 -> all four unset',
  allState(gcdStates('13l1l1l1l5'), 'unset'), JSON.stringify(gcdStates('13l1l1l1l5')));
check('mixed gcd 13t1q1v1m5 -> granted, denied, granted, denied',
  (() => {
    const s = gcdStates('13t1q1v1m5');
    return s.ad_storage === 'granted' && s.analytics_storage === 'denied' &&
      s.ad_user_data === 'granted' && s.ad_personalization === 'denied';
  })(), JSON.stringify(gcdStates('13t1q1v1m5')));
check('last request wins: deny then grant -> granted, and the change is flagged',
  (() => {
    const cc = Q.decodeConsent(auditWith({ gaRequests: [
      GA + '&en=page_view&gcd=11p1p1p1p5',
      GA + '&en=page_view&gcd=11t1t1t1t1'
    ] }));
    return cc.present && cc.states.ad_storage === 'granted' &&
      cc.notes.some(n => n.includes('changed during this page load'));
  })());
check('last request wins the other way: grant then deny -> denied',
  (() => {
    const cc = Q.decodeConsent(auditWith({ gaRequests: [
      GA + '&en=page_view&gcd=11t1t1t1t1',
      GA + '&en=page_view&gcd=11p1p1p1p5'
    ] }));
    return cc.states.ad_storage === 'denied';
  })());
check('lowercase gcs g100 decodes (case-insensitive)',
  consentFor('&en=page_view&gcs=g100').states.ad_storage === 'denied');
check('gcs G1-- means "not required", not "not seen"',
  (() => {
    const cc = consentFor('&en=page_view&gcs=G1--');
    return cc.present && cc.states.ad_storage === 'not required' &&
      cc.states.analytics_storage === 'not required';
  })());

section('checkoutSandbox — Shopify checkout pages are not "not found"');
function sandboxAudit(over) {
  return auditWith(Object.assign({
    url: 'https://shop.example/checkouts/abc123/thank_you',
    stackCtx: {
      globalsPresent: ['Shopify'], srcs: [], resourceUrls: [],
      meta: {}, cookieNames: [], domSelectorsPresent: []
    }
  }, over || {}));
}
check('checkout URL + Shopify global -> sandbox true, with the Web Pixels note',
  (() => {
    const s = Q.checkoutSandbox(sandboxAudit());
    return s.sandbox === true && s.isShopify === true && s.note.includes('Web Pixels');
  })(), JSON.stringify(Q.checkoutSandbox(sandboxAudit())));
check('checkout URL + Web Pixels manager in resources -> sandbox true (no global needed)',
  (() => {
    const s = Q.checkoutSandbox(sandboxAudit({
      stackCtx: {
        globalsPresent: [], srcs: ['https://cdn.shopify.com/web-pixels-manager.js'],
        resourceUrls: [], meta: {}, cookieNames: [], domSelectorsPresent: []
      }
    }));
    return s.sandbox === true && s.isShopify === true;
  })());
check('checkout URL but NO Shopify evidence -> not a sandbox (URL alone is never enough)',
  Q.checkoutSandbox(sandboxAudit({
    stackCtx: {
      globalsPresent: [], srcs: [], resourceUrls: [],
      meta: {}, cookieNames: [], domSelectorsPresent: []
    }
  })).sandbox === false);
check('storefront URL + Shopify global -> not a sandbox (not a checkout page)',
  Q.checkoutSandbox(sandboxAudit({ url: 'https://shop.example/products/hoodie' })).sandbox === false);
check('shopifyCheck carries the sandbox verdict',
  (() => {
    const s = Q.shopifyCheck(sandboxAudit(), []);
    return s.isShopify === true && s.checkoutSandbox === true &&
      typeof s.sandboxNote === 'string' && s.sandboxNote.length > 0;
  })());
check('non-Shopify page -> not Shopify, not a sandbox',
  (() => {
    const s = Q.shopifyCheck(auditWith({ url: 'https://shop.example/checkouts/abc' }), []);
    return s.isShopify === false && s.checkoutSandbox === false;
  })());

section('purchaseEventsObserved — the payload line is earned');
check('no purchase/checkout events observed -> 0',
  Q.purchaseEventsObserved(auditWith({})) === 0);
check('one GA4 purchase in eventParams -> 1',
  Q.purchaseEventsObserved(auditWith({
    eventParams: [{ sigId: 'google', event: 'Purchase', params: { value: 10, currency: 'USD', transaction_id: 'T1', __itemsCount: 1 } }]
  })) === 1);
check('purchase in a GA request counts too',
  Q.purchaseEventsObserved(auditWith({
    gaRequests: [GA + '&en=purchase&epn.value=42.5&ep.currency=EUR&ep.transaction_id=T9&pr1=idA']
  })) === 1);
check('add_to_cart and begin_checkout count (the section judges them)',
  Q.purchaseEventsObserved(auditWith({
    eventParams: [
      { sigId: 'google', event: 'AddToCart', params: {} },
      { sigId: 'google', event: 'InitiateCheckout', params: {} }
    ]
  })) === 2);
check('PageView alone does not count',
  Q.purchaseEventsObserved(auditWith({
    eventParams: [{ sigId: 'meta', event: 'PageView', params: {} }],
    gaRequests: [GA + '&en=page_view']
  })) === 0);

section('healthScore — silent rule: blocked tags and sandbox pages are exempt');
check('a blocked tag with eventCapable:true loses nothing silent (score 100)',
  (() => {
    const hs = Q.healthScore(auditWith({
      gaRequests: [GA + '&en=page_view&gcs=G111'],
      tags: [{
        id: 'meta', name: 'Meta', category: 'Ad platform', found: true,
        signals: { global: false, script: true, network: false },
        scriptUrls: ['https://connect.facebook.net/en_US/fbevents.js'],
        groups: [], ids: [], events: [], warnings: [], eventCapable: true
      }]
    }), []);
    return hs.score === 100;
  })());
check('a sandbox page with a found-but-eventless ad platform loses nothing silent',
  (() => {
    const hs = Q.healthScore(sandboxAudit({
      gaRequests: [GA + '&en=page_view&gcs=G111'],
      tags: [{
        id: 'meta', name: 'Meta', category: 'Ad platform', found: true,
        signals: { global: true, script: true, network: false },
        scriptUrls: [], groups: [], ids: ['123'], events: [], warnings: [], eventCapable: true
      }]
    }), []);
    return hs.score === 100;
  })());
check('sanity: the same tag on a normal page still loses −5 silent',
  (() => {
    const hs = Q.healthScore(auditWith({
      gaRequests: [GA + '&en=page_view&gcs=G111'],
      tags: [{
        id: 'meta', name: 'Meta', category: 'Ad platform', found: true,
        signals: { global: true, script: true, network: true },
        scriptUrls: [], groups: [], ids: ['123'], events: [], warnings: [], eventCapable: true
      }]
    }), []);
    return hs.score === 95;
  })());

section('decodeConsent — firedWhileDenied');
c = Q.decodeConsent(auditWith({
  gaRequests: [GA + '&en=page_view&gcs=G100'],
  tags: [
    { id: 'meta', name: 'Meta', category: 'Ad platform', found: true },
    { id: 'google', name: 'Google Ads & GA4', category: 'Ad platform', found: true },
    { id: 'hotjar', name: 'Hotjar', category: 'Experience & CRM', found: true }
  ]
}));
check('ad_storage denied + ad platforms found -> firedWhileDenied lists ad platforms only',
  JSON.stringify(c.firedWhileDenied) === JSON.stringify(['meta', 'google']),
  JSON.stringify(c.firedWhileDenied));
check('the note carries the cookieless-ping wording verbatim',
  c.notes.some(n => n.includes('fired with ad_storage denied — verify these are cookieless pings, not storage fires')),
  JSON.stringify(c.notes));
c = consentFor('&en=page_view&gcs=G111');
check('ad_storage granted -> firedWhileDenied empty',
  Array.isArray(c.firedWhileDenied) && c.firedWhileDenied.length === 0);

/* ---------- 3. dedup readiness ---------- */
section('dedupReadiness');
let d = Q.dedupReadiness(auditWith({
  eventParams: [
    { sigId: 'meta', event: 'Purchase', params: { value: 10, currency: 'USD', event_id: 'order-1' } },
    { sigId: 'tiktok', event: 'Purchase', params: { value: 10, currency: 'USD' } },
    { sigId: 'meta', event: 'PageView', params: {} }
  ]
}));
check('Meta purchase with event_id -> hasEventId true; TikTok without -> false; non-purchase ignored',
  d.length === 2 &&
  d.find(x => x.sigId === 'meta').hasEventId === true &&
  d.find(x => x.sigId === 'tiktok').hasEventId === false, JSON.stringify(d));
d = Q.dedupReadiness(auditWith({
  eventParams: [{ sigId: 'meta', event: 'Purchase', params: { value: 1, currency: 'USD' } }],
  gaRequests: []
}));
check('Meta purchase via fbq options object (eventID merged by the detector) counts too',
  d.length === 1 && d[0].hasEventId === false, JSON.stringify(d));
d = Q.dedupReadiness(auditWith({
  gaRequests: [GA + '&en=purchase&epn.value=5&ep.event_id=order-9']
}));
check('GA4 purchase with ep.event_id in the request -> hasEventId true',
  d.length === 1 && d[0].sigId === 'google' && d[0].hasEventId === true, JSON.stringify(d));
d = Q.dedupReadiness(auditWith({ eventParams: [{ sigId: 'meta', event: 'PageView', params: {} }] }));
check('no purchase observed anywhere -> empty list', d.length === 0, JSON.stringify(d));

/* ---------- 4. health score (rubric math, computed by hand) ---------- */
section('healthScore — published rubric');
check('RUBRIC is exported with 7 rules, each {rule, points, max}',
  Array.isArray(Q.RUBRIC) && Q.RUBRIC.length === 7 &&
  Q.RUBRIC.every(r => typeof r.rule === 'string' && typeof r.points === 'number' && typeof r.max === 'number'));

const fixtureAudit = auditWith({
  gaRequests: [GA + '&en=page_view&gcs=G111'],
  tags: [
    { id: 'meta', name: 'Meta', category: 'Ad platform', found: true, eventCapable: true,
      events: ['PageView'], warnings: ['Pixel 123 is installed twice — a common cause of double-counted conversions.'] },
    { id: 'tiktok', name: 'TikTok', category: 'Ad platform', found: true, eventCapable: true,
      events: [], warnings: [] },
    { id: 'google', name: 'Google Ads & GA4', category: 'Analytics', found: true, eventCapable: true,
      events: [], warnings: [] }
  ],
  unidentified: ['a.example', 'b.example', 'c.example', 'd.example']
});
const fixtureIssues = [
  { sigId: 'google', event: 'Purchase', severity: 'error', code: 'MISSING_TXN', message: 'x' },
  { sigId: 'google', event: 'Purchase', severity: 'error', code: 'MISSING_ITEMS', message: 'x' },
  { sigId: 'google', event: 'AddToCart', severity: 'warn', code: 'MISSING_VALUE', message: 'x' }
];
const hs = Q.healthScore(fixtureAudit, fixtureIssues);
/* by hand: errors 2×−8=−16 · warns 1×−3=−3 · duplicate −10 · silent TikTok −5
 * (Google is Analytics — the silent rule counts ad platforms only) ·
 * unidentified 4>3 → −4 · consent present → 0. Total −38 -> 62.
 * Grade bands (published with the rubric): >=85 Strong, >=65 Fair,
 * >=40 At risk, else Critical — so 62 is At risk. */
check('fixture score is exactly 62', hs.score === 62, 'score = ' + hs.score + ' breakdown ' + JSON.stringify(hs.breakdown));
check('fixture grade is At risk (62 < 65)', hs.grade === 'At risk', hs.grade);
check('breakdown has the 5 applied deductions', hs.breakdown.length === 5, JSON.stringify(hs.breakdown.map(b => b.points)));

let hs2 = Q.healthScore(auditWith({}), [
  ...Array(6).fill({ sigId: 'google', event: 'Purchase', severity: 'error', code: 'X', message: 'x' })
]);
check('error cap: 6 errors deduct −32, not −48', hs2.score === 68, 'score = ' + hs2.score);

/* v3.1.1: the consent deduction is scoped to Google tags — the fixture
 * therefore carries a found Google tag (Analytics category, so the
 * silent-ad-platform rule does not also fire). The no-Google case is
 * covered in run-v311-checks.mjs. */
hs2 = Q.healthScore(auditWith({
  tags: [
    { id: 'meta', name: 'Meta', category: 'Ad platform', found: true, eventCapable: true, events: ['PageView'], warnings: [] },
    { id: 'google', name: 'Google Ads & GA4', category: 'Analytics', found: true, eventCapable: true, events: [], warnings: [] }
  ]
}), []);
check('consent absent with Google tags installed -> −10 (score 90, Strong)',
  hs2.score === 90 && hs2.grade === 'Strong', 'score = ' + hs2.score);

hs2 = Q.healthScore(auditWith({
  gaRequests: [GA + '&en=page_view&gcs=G100'],
  tags: [{ id: 'meta', name: 'Meta', category: 'Ad platform', found: true, eventCapable: true, events: ['PageView'], warnings: [] }]
}), []);
check('firedWhileDenied -> −5 (score 95)', hs2.score === 95, 'score = ' + hs2.score);

hs2 = Q.healthScore(auditWith({
  tags: [{ id: 'meta', name: 'Meta', category: 'Ad platform', found: true, eventCapable: true, events: ['PageView'], warnings: [] }],
  gaRequests: [GA + '&en=page_view&gcs=G111']
}), []);
check('clean audit -> 100, Strong, empty breakdown',
  hs2.score === 100 && hs2.grade === 'Strong' && hs2.breakdown.length === 0, JSON.stringify(hs2));

/* Maximum realistic damage, by hand: errors capped −32 · warns capped −12 ·
 * duplicates 2 tags −20 · silent ad platforms 3 −15 · unidentified −4 = −83
 * -> score 17, Critical, and never below 0. (v3.1.1: no consent deduction
 * here — the fixture runs no Google tags, and the −10 is Google-scoped.) */
const maxDamage = auditWith({
  tags: [0, 1, 2].map(n => ({
    id: 'ad' + n, name: 'Ad ' + n, category: 'Ad platform', found: true, eventCapable: true,
    events: [], warnings: n < 2 ? ['Pixel X is installed twice — dup.'] : []
  })),
  unidentified: ['a', 'b', 'c', 'd']
});
hs2 = Q.healthScore(maxDamage, [
  ...Array(6).fill({ sigId: 'google', event: 'Purchase', severity: 'error', code: 'X', message: 'x' }),
  ...Array(6).fill({ sigId: 'google', event: 'AddToCart', severity: 'warn', code: 'Y', message: 'x' })
]);
check('maximum rubric damage -> score exactly 17, Critical, never negative',
  hs2.score === 17 && hs2.grade === 'Critical', 'score = ' + hs2.score + ' ' + JSON.stringify(hs2.breakdown));

/* ---------- 5. can't-see checklist ---------- */
section('cantSeeChecklist');
const cs = Q.cantSeeChecklist();
check('six server-side items, every one routed to Deep Test with a plain why',
  cs.length === 6 && cs.every(x => x.service === 'Deep Test' && x.item && x.why),
  JSON.stringify(cs.map(x => x.item)));

/* ---------- 6. diff ---------- */
section('diffAudits');
const oldA = auditWith({
  tags: [
    { id: 'meta', name: 'Meta', category: 'Ad platform', found: true, eventCapable: true, events: ['PageView'], warnings: [] },
    { id: 'google', name: 'Google', category: 'Analytics', found: true, eventCapable: true, events: ['PageView'], warnings: [] }
  ]
});
const newA = auditWith({
  tags: [
    { id: 'meta', name: 'Meta', category: 'Ad platform', found: true, eventCapable: true, events: ['PageView', 'Purchase'], warnings: [] },
    { id: 'tiktok', name: 'TikTok', category: 'Ad platform', found: true, eventCapable: true, events: ['ViewContent'], warnings: [] }
  ]
});
const oldI = [{ sigId: 'google', event: 'Purchase', severity: 'error', code: 'MISSING_TXN', message: 'x' }];
const newI = [{ sigId: 'meta', event: 'Purchase', severity: 'error', code: 'MISSING_VALUE', message: 'x' }];
const diff = Q.diffAudits(oldA, newA, oldI, newI);
check('addedTags / removedTags',
  JSON.stringify(diff.addedTags) === JSON.stringify(['tiktok']) &&
  JSON.stringify(diff.removedTags) === JSON.stringify(['google']), JSON.stringify(diff));
check('addedEvents / removedEvents in sig:event form',
  diff.addedEvents.includes('meta:Purchase') && diff.addedEvents.includes('tiktok:ViewContent') &&
  JSON.stringify(diff.removedEvents) === JSON.stringify(['google:PageView']), JSON.stringify(diff));
check('fixedIssues = the old MISSING_TXN; newIssues = the new MISSING_VALUE',
  diff.fixedIssues.length === 1 && diff.fixedIssues[0].code === 'MISSING_TXN' &&
  diff.newIssues.length === 1 && diff.newIssues[0].code === 'MISSING_VALUE', JSON.stringify(diff));
/* By hand under the v3.1.1 Google-scoped consent rule: oldA runs a Google
 * tag with no consent signals -> 1 error (−8) + consent absent (−10) = 82;
 * newA runs no Google tags at all -> 1 error (−8) only = 92. Delta +10. */
check('scoreDelta is +10 for this pair (82 -> 92)', diff.scoreDelta === 10, 'delta = ' + diff.scoreDelta);

/* ---------- 7. exporters ---------- */
section('toCSV / toJSON');
const csvAudit = auditWith({
  tags: [{ id: 'meta', name: 'Weird, "Tag"', category: 'Ad platform', found: true,
           ids: ['123'], events: ['PageView'], warnings: [] }]
});
const csv = Q.toCSV(csvAudit, fixtureIssues, hs);
check('CSV escapes commas and quotes (RFC-style doubling)',
  csv.includes('"Weird, ""Tag"""'), csv.split('\n').find(l => l.includes('Weird')) || 'row missing');
check('CSV carries summary, tags, events and issues sections',
  csv.includes('Health score,62') && csv.includes('Tag,Category,Found,IDs,Events,Warnings') &&
  csv.includes('Platform,Event') && csv.includes('Severity,Platform,Event,Code,Message') &&
  csv.includes('MISSING_TXN'), 'sections missing');
const js = JSON.parse(Q.toJSON(csvAudit, fixtureIssues, hs, c, d));
check('toJSON parses and carries score, consent, dedup and the cant-see list',
  js.healthScore.score === 62 && Array.isArray(js.consent && js.consent.firedWhileDenied) &&
  Array.isArray(js.dedupReadiness) && js.cantSee.length === 6 &&
  js.tags[0].name === 'Weird, "Tag"', JSON.stringify(Object.keys(js)));

/* ---------- 8. detector end-to-end: eventParams + gaRequests ---------- */
section('detector v2.1 additions — fixtures in a vm');
const signaturesSrc = readFileSync(join(root, 'signatures.js'), 'utf8');
const detectorSrc = readFileSync(join(root, 'detector.js'), 'utf8');
function runHtml(html) {
  const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]);
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const scriptEls = srcs.map(src => ({ src }));
  const sandbox = { console, URL };
  sandbox.window = sandbox;
  sandbox.document = { getElementsByTagName: tag => (tag === 'script' ? scriptEls : []), scripts: scriptEls };
  sandbox.location = { hostname: 'fixture.local', href: 'https://fixture.local/' };
  vm.createContext(sandbox);
  inline.forEach(code => vm.runInContext(code, sandbox));
  vm.runInContext(signaturesSrc, sandbox, { filename: 'signatures.js' });
  vm.runInContext(detectorSrc, sandbox, { filename: 'detector.js' });
  return sandbox.__SYNCOPS_AUDIT_RESULT__;
}
const r1 = runHtml(readFileSync(join(root, 'test', 'fixture.html'), 'utf8'));
check('fixture.html: no detector error', !r1.error, r1.error);
const gPurchase = (r1.eventParams || []).find(e => e.sigId === 'google' && e.event === 'Purchase');
check('fixture.html: the dataLayer purchase params were captured (value 99, USD)',
  !!gPurchase && gPurchase.params.value === 99 && gPurchase.params.currency === 'USD',
  JSON.stringify(r1.eventParams));
const r1Issues = Q.validatePayloads(r1);
check('fixture.html: validation flags MISSING_TXN + MISSING_ITEMS, not value/currency',
  hasIssue(r1Issues, 'google', 'MISSING_TXN') && hasIssue(r1Issues, 'google', 'MISSING_ITEMS') &&
  !hasIssue(r1Issues, 'google', 'MISSING_VALUE') && !hasIssue(r1Issues, 'google', 'MISSING_CURRENCY'),
  JSON.stringify(r1Issues));
check('fixture.html: gaRequests is an array (empty — the fixture fires no beacons)',
  Array.isArray(r1.gaRequests) && r1.gaRequests.length === 0, JSON.stringify(r1.gaRequests));

const r3 = runHtml(readFileSync(join(root, 'test', 'fixture-network.html'), 'utf8'));
check('fixture-network.html: the g/collect beacon URL lands in gaRequests',
  Array.isArray(r3.gaRequests) && r3.gaRequests.length === 1 && r3.gaRequests[0].includes('/g/collect'),
  JSON.stringify(r3.gaRequests));
check('fixture-network.html: no consent params on it -> decodeConsent present:false',
  Q.decodeConsent(r3).present === false);
const klav = (r3.eventParams || []).find(e => e.sigId === 'klaviyo' && e.event === 'Purchase');
check('fixture-network.html: Klaviyo Placed Order params captured ($value shape kept raw)',
  !!klav && klav.params.value === 99, JSON.stringify(r3.eventParams));

section('detector v2.1 additions — param caps on a synthetic page');
const bigParams = { value: 12, currency: 'USD' };
for (let i = 0; i < 50; i++) bigParams['k' + i] = 'x'.repeat(300);
bigParams.items = [{ item_id: 'A', item_name: 'Shoe' }, { item_id: 'B' }, { item_id: 'C' }];
const capHtml = '<script>window.fbq=function(){window.fbq.queue.push(Array.prototype.slice.call(arguments));};' +
  'window.fbq.queue=[["init","111"],["track","Purchase",' + JSON.stringify(bigParams) +
  ',{"eventID":"order-77"}]];</' + 'script>';
const rc = runHtml(capHtml);
const mp = (rc.eventParams || []).find(e => e.sigId === 'meta' && e.event === 'Purchase');
check('synthetic: Meta purchase captured with the fbq options eventID merged in as event_id',
  !!mp && mp.params.event_id === 'order-77', JSON.stringify(rc.eventParams));
check('synthetic: params capped at 40 keys',
  !!mp && Object.keys(mp.params).length <= 40, mp ? String(Object.keys(mp.params).length) : 'missing');
check('synthetic: items array became a count + __itemsCount + first-item keys',
  !!mp && mp.params.__itemsCount === 3 && mp.params.items === 3 &&
  Array.isArray(mp.params.__firstItemKeys) && mp.params.__firstItemKeys.includes('item_id'),
  mp ? JSON.stringify(mp.params.__itemsCount) : 'missing');
check('synthetic: long strings truncated to 120 chars',
  !!mp && Object.values(mp.params).every(v => typeof v !== 'string' || v.length <= 120));
check('synthetic: dedupReadiness sees the merged event_id',
  Q.dedupReadiness(rc).some(x => x.sigId === 'meta' && x.hasEventId === true),
  JSON.stringify(Q.dedupReadiness(rc)));

/* ---------- summary ---------- */
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
