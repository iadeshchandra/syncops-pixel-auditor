/*
 * SyncOps Pixel Auditor — v3.1.1 checks (node, no dependencies).
 *
 * Covers the v3.1.1 fairness + privacy patch:
 *   - quality.js stripParamsForStore: the copy of an audit that may be
 *     persisted (pa_history) or exported keeps event names, platforms,
 *     parameter KEYS and shapes — never parameter VALUES. A fixture
 *     carrying a real-looking email, phone, order total and transaction
 *     ID must leave no trace of any of them in the stored JSON, while
 *     the live (input) audit is untouched, and the stripped copy still
 *     re-validates, dedup-checks, consent-decodes and diffs correctly.
 *   - health-score fairness: the −10 "No Consent Mode signals"
 *     deduction is scoped to pages running Google tags (or a GTM
 *     container); a tag blockedTags() proves never ran can no longer
 *     be counted as "fired while denied" (−5).
 *   - manifest: version 3.1.1 and the rewritten ≤132-char description.
 *   - wiring: popup.js saves and panel.js exports/imports only
 *     stripped copies (text-level assertions, the house pattern).
 *
 * The pre-existing suites are the regression lines and run separately.
 *
 * Run: node test/run-v311-checks.mjs   (exit code 0 = all passed)
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('  PASS  ' + name); }
  else { failed++; console.log('  FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}
function section(t) { console.log('\n' + t); }

const Q = require(join(root, 'quality.js'));
check('quality.js loads with the v3.1.1 export',
  typeof Q.stripParamsForStore === 'function');

const GA = 'https://www.google-analytics.com/g/collect?v=2&tid=G-TEST123';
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

/* ---------- 1. stripParamsForStore ---------- */
section('stripParamsForStore — values out, keys and shapes kept');

const EMAIL = 'rahim.customer@gmail.com';
const PHONE = '+8801712345678';
const TXN = 'ORDER-5001';
const live = auditWith({
  eventParams: [{
    sigId: 'meta', event: 'Purchase',
    params: {
      value: 129.99, currency: 'BDT', event_id: 'evt-9',
      email: EMAIL, phone_number: PHONE,
      user_data: { em: EMAIL, ph: PHONE },
      content_ids: ['SKU-1', 'SKU-2'],
      items: 2, __itemsCount: 2, __firstItemKeys: ['item_id', 'price']
    }
  }],
  gaRequests: [GA + '&en=purchase&epn.value=129.99&ep.currency=BDT' +
    '&ep.transaction_id=' + TXN + '&ep.event_id=evt-9&pr1=idSKU-1&gcs=G100&gcd=11p1p1p1p5']
});
check('fixture sanity: the live audit really carries PII (piiScan finds it)',
  Q.piiScan(live).length > 0, JSON.stringify(Q.piiScan(live)));

const stored = Q.stripParamsForStore(live);
const storedJson = JSON.stringify(stored);
check('the email appears NOWHERE in the stored copy',
  !storedJson.includes(EMAIL) && !storedJson.includes('rahim.customer') && !storedJson.includes('gmail'),
  storedJson.slice(0, 300));
check('the phone appears NOWHERE in the stored copy',
  !storedJson.includes(PHONE) && !storedJson.includes('880171'), storedJson.slice(0, 300));
check('the transaction ID appears NOWHERE in the stored copy (params or GA URL)',
  !storedJson.includes(TXN), storedJson.slice(0, 300));
check('the order total appears NOWHERE in the stored copy',
  !storedJson.includes('129.99'), storedJson.slice(0, 300));
check('item SKUs appear NOWHERE in the stored copy',
  !storedJson.includes('SKU-1') && !storedJson.includes('SKU-2'), storedJson.slice(0, 300));

const sp = stored.eventParams[0];
check('event name and platform survive stripping',
  sp.sigId === 'meta' && sp.event === 'Purchase');
check('scalar values become the <value> descriptor, keys kept',
  sp.params.value === '<value>' && sp.params.currency === '<value>' &&
  sp.params.event_id === '<value>' && sp.params.email === '<value>',
  JSON.stringify(sp.params));
check('nested objects keep their keys with stripped leaves (user_data.em / .ph)',
  sp.params.user_data && sp.params.user_data.em === '<value>' && sp.params.user_data.ph === '<value>',
  JSON.stringify(sp.params.user_data));
check('arrays become a count descriptor (<2 items>)',
  sp.params.content_ids === '<2 items>', JSON.stringify(sp.params.content_ids));
check('item counts survive as counts (items + __itemsCount stay numeric)',
  sp.params.items === 2 && sp.params.__itemsCount === 2, JSON.stringify(sp.params));
check('__firstItemKeys (key NAMES, i.e. shape) survives verbatim',
  JSON.stringify(sp.params.__firstItemKeys) === JSON.stringify(['item_id', 'price']));

check('the live audit is NOT mutated by stripping',
  live.eventParams[0].params.value === 129.99 && live.eventParams[0].params.email === EMAIL &&
  live.gaRequests[0].includes(TXN));

const sga = stored.gaRequests[0];
check('GA URL keeps the decode inputs (en, gcs, gcd) verbatim',
  sga.includes('en=purchase') && sga.includes('gcs=G100') && sga.includes('gcd=11p1p1p1p5'), sga);
check('GA URL values are replaced by the encoded descriptor',
  sga.includes('epn.value=%3Cvalue%3E') && sga.includes('ep.transaction_id=%3Cvalue%3E'), sga);
check('GA URL keeps prN keys so item counts still parse', /[?&]pr1=/.test(sga), sga);

section('stripParamsForStore — the stored copy still works');
check('consent still decodes from the stored GA requests (all denied)',
  (() => { const c = Q.decodeConsent(stored); return c.present && c.states.ad_storage === 'denied'; })());
check('validating the stored copy invents NO missing-field errors',
  Q.validatePayloads(stored).length === 0, JSON.stringify(Q.validatePayloads(stored)));
check('dedup readiness still sees the event_id as present on the stored copy',
  (() => { const d = Q.dedupReadiness(stored); return d.length > 0 && d.every(x => x.hasEventId); })(),
  JSON.stringify(Q.dedupReadiness(stored)));
check('piiScan of the stored copy finds nothing (values are gone)',
  Q.piiScan(stored).length === 0, JSON.stringify(Q.piiScan(stored)));
check('diff of a stored audit against itself is empty and numeric',
  (() => {
    const d = Q.diffAudits(stored, stored, [], []);
    return d.addedTags.length === 0 && d.removedTags.length === 0 &&
      d.addedEvents.length === 0 && typeof d.scoreDelta === 'number';
  })());
check('stripParamsForStore tolerates junk input',
  Q.stripParamsForStore(null) === null && Q.stripParamsForStore({}).eventParams === undefined);

/* ---------- 2. health-score fairness ---------- */
section('healthScore — consent deduction is Google-scoped');

const metaTikTokOnly = auditWith({
  tags: [
    tag('meta', { found: true, events: ['PageView'] }),
    tag('tiktok', { found: true, events: ['PageView'] })
  ]
});
let hs = Q.healthScore(metaTikTokOnly, []);
check('no Google tags -> NO consent deduction and no rubric line for it',
  hs.score === 100 && !hs.breakdown.some(b => /Consent Mode/.test(b.label)),
  'score = ' + hs.score + ' ' + JSON.stringify(hs.breakdown));

hs = Q.healthScore(auditWith({
  tags: [
    tag('meta', { found: true, events: ['PageView'] }),
    tag('google', { found: true, category: 'Analytics', events: ['PageView'] })
  ]
}), []);
check('Google tag found, no consent signals -> −10 applies',
  hs.score === 90 && hs.breakdown.some(b => /Consent Mode/.test(b.label) && b.points === -10),
  'score = ' + hs.score + ' ' + JSON.stringify(hs.breakdown));

hs = Q.healthScore(auditWith({
  tags: [tag('meta', { found: true, events: ['PageView'] })],
  gtm: { containers: ['GTM-TEST1'], dataLayerPresent: true },
  dataLayerLog: [{ event: 'gtm.js', ecommerce: false }]
}), []);
check('GTM container present (no Google tag row) -> −10 applies',
  hs.score === 90 && hs.breakdown.some(b => /Consent Mode/.test(b.label)),
  'score = ' + hs.score + ' ' + JSON.stringify(hs.breakdown));

check('the published rubric describes the Google scoping',
  Q.RUBRIC.some(r => /Consent Mode/.test(r.rule) && /no Google tags are never deducted/.test(r.rule)),
  JSON.stringify(Q.RUBRIC.map(r => r.rule)));

section('firedWhileDenied — a proven-blocked tag cannot have fired');

const blockedMeta = tag('meta', {
  found: true, /* the detector counts the loader itself as presence */
  signals: { global: false, script: true, network: false },
  scriptUrls: ['https://connect.facebook.net/en_US/fbevents.js'],
  ids: [], events: [], eventCapable: false
});
const firedTikTok = tag('tiktok', {
  found: true, signals: { global: true, script: false, network: true },
  ids: ['TT123'], events: ['PageView']
});
const deniedAudit = auditWith({
  gaRequests: [GA + '&en=page_view&gcs=G100'],
  tags: [blockedMeta, firedTikTok]
});
check('fixture sanity: blockedTags flags the meta shape',
  Q.blockedTags(deniedAudit).some(b => b.sigId === 'meta'),
  JSON.stringify(Q.blockedTags(deniedAudit)));
let consent = Q.decodeConsent(deniedAudit);
check('firedWhileDenied lists the tag that ran, NOT the blocked one',
  JSON.stringify(consent.firedWhileDenied) === JSON.stringify(['tiktok']),
  JSON.stringify(consent.firedWhileDenied));
hs = Q.healthScore(deniedAudit, []);
check('score: −5 once (for the tag that fired), never for the blocked tag',
  hs.score === 95 && hs.breakdown.filter(b => /fired while ad_storage/.test(b.label)).length === 1,
  'score = ' + hs.score + ' ' + JSON.stringify(hs.breakdown));

const blockedOnlyAudit = auditWith({
  gaRequests: [GA + '&en=page_view&gcs=G100'],
  tags: [blockedMeta]
});
consent = Q.decodeConsent(blockedOnlyAudit);
hs = Q.healthScore(blockedOnlyAudit, []);
check('only a blocked tag present -> firedWhileDenied empty, no −5',
  consent.firedWhileDenied.length === 0 && hs.score === 100,
  'fired = ' + JSON.stringify(consent.firedWhileDenied) + ' score = ' + hs.score);

/* ---------- 3. manifest ---------- */
section('manifest — v3.1.1');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
/* This suite guards the v3.1.1 behaviours, not the exact version pin —
 * the live pin lives in run-checks.mjs. Accept 3.1.1 or any later
 * version so the suite stays a valid regression line after bumps. */
check('version is 3.1.1 or later',
  typeof manifest.version === 'string' &&
  manifest.version.split('.').map(Number).reduce((a, n, i) => a + n * [10000, 100, 1][i], 0) >= 30101,
  manifest.version);
check('description fits the 132-char store limit',
  typeof manifest.description === 'string' && manifest.description.length <= 132,
  'length = ' + (manifest.description || '').length);
check('description is the rewritten natural sentence (no stale v2 text)',
  /read locally, nothing sent/.test(manifest.description) && !/30\+/.test(manifest.description),
  manifest.description);

/* ---------- 4. wiring (text-level, house pattern) ---------- */
section('wiring — only stripped copies are stored or exported');
const popupJs = readFileSync(join(root, 'popup.js'), 'utf8');
const panelJs = readFileSync(join(root, 'panel.js'), 'utf8');
check('popup.js defines storedAuditCopy over Q.stripParamsForStore',
  popupJs.includes('function storedAuditCopy') && popupJs.includes('Q.stripParamsForStore'));
check('popup.js history save stores the stripped copy',
  popupJs.includes('audit: storedAuditCopy(lastResult)'));
check('popup.js report payload also stores only the stripped copy (no raw audit: lastResult anywhere)',
  (popupJs.match(/audit: storedAuditCopy\(lastResult\)/g) || []).length >= 2 && !popupJs.includes('audit: lastResult'));
check('panel.js defines storedAuditCopy over Q.stripParamsForStore',
  panelJs.includes('function storedAuditCopy') && panelJs.includes('Q.stripParamsForStore'));
check('panel.js history export maps entries through the stripper',
  panelJs.includes('entries.map(strippedEntry)'));
check('panel.js history import strips before storing',
  panelJs.includes('.map(strippedEntry)'));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed === 0 ? 0 : 1);
