/*
 * Pixel Lens by SyncOps — automated checks (node, no dependencies).
 *
 * Level of verification achieved here:
 *   1. manifest.json validity: parses, MV3 fields, minimal base permissions
 *      (host access exists ONLY as optional_host_permissions, requested
 *      per-domain at walk time), store description length, real PNG icons.
 *   2. Popup face: the honesty block (incl. the v2 walk sentence) and studio
 *      footer verbatim; the walk UI and teardown calls present.
 *   3. Signature engine unit checks: the pure matcher in signatures.js run
 *      against URL/global fixture sets for 15+ signatures, positive and
 *      negative, incl. ID extraction and Segment's corroboration rule.
 *   4. Matrix builder checks: synthetic walk data in -> exact matrix and
 *      exact aligned plain-text table out.
 *   5. Detector logic END-TO-END against the shipped fixtures: each
 *      fixture's inline stub scripts + script-tag srcs are loaded into a
 *      node `vm` context with a hand-rolled minimal DOM stub (script tags
 *      only — that is all detector.js reads from the document),
 *      signatures.js + detector.js run exactly as injected, and the result
 *      object is asserted. All v1 fixture expectations still apply.
 *
 * What this does NOT prove: loading the extension in a real Chrome, the
 * permission prompt, content-script registration, and storage.session
 * behaviour. That is owner-hand — see test/OWNER-TEST.md.
 *
 * Run: node test/run-checks.mjs   (exit code 0 = all checks passed)
 */
import { readFileSync, existsSync } from 'node:fs';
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

/* ---------- 1. manifest ---------- */
section('manifest.json');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
check('manifest_version is 3', manifest.manifest_version === 3);
check('name is "Pixel Lens"', manifest.name === 'Pixel Lens');
check('version is 3.3.0', manifest.version === '3.3.0');
check('description ≤ 132 chars (store limit)',
  typeof manifest.description === 'string' && manifest.description.length <= 132,
  'length = ' + (manifest.description || '').length);
check('permissions are exactly [activeTab, scripting, storage, sidePanel, contextMenus]',
  JSON.stringify([...(manifest.permissions || [])].sort()) ===
  JSON.stringify(['activeTab', 'contextMenus', 'scripting', 'sidePanel', 'storage']),
  JSON.stringify(manifest.permissions));
check('no host_permissions (no standing host access)', !('host_permissions' in manifest));
check('optional_host_permissions is http/https only (per-domain grants at walk time)',
  JSON.stringify(manifest.optional_host_permissions || []) ===
  JSON.stringify(['http://*/*', 'https://*/*']),
  JSON.stringify(manifest.optional_host_permissions));
check('action.default_popup is popup.html', manifest.action && manifest.action.default_popup === 'popup.html');
for (const size of [16, 32, 48, 128]) {
  const p = join(root, 'icons', `icon${size}.png`);
  const ok = existsSync(p) && readFileSync(p).subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  check(`icons/icon${size}.png exists and is a PNG`, ok);
}

/* ---------- 2. popup face ---------- */
section('popup face');
const popupHtml = readFileSync(join(root, 'popup.html'), 'utf8');
const popupJs = readFileSync(join(root, 'popup.js'), 'utf8');
check('honesty block: names the server-side half',
  popupHtml.includes('The server-side half — Conversions API — cannot be seen from a browser'));
check('honesty block: verified in platform test tools',
  popupHtml.includes('verified inside each platform\'s own test tools'));
check('honesty block: v2 walk sentence (steps not visited are not audited)',
  popupHtml.includes('steps you did not visit are not audited'));
check('footer carries the studio line',
  popupHtml.includes('SyncOps Studio — you hire the architect, not a server.'));
check('primary action is "Audit this page"', popupHtml.includes('Audit this page'));
check('walk UI present (domain input, start, stop)',
  popupHtml.includes('id="domainInput"') && popupHtml.includes('Start funnel walk') &&
  popupHtml.includes('Stop &amp; build report'));
check('matrix.js is loaded by the popup', popupHtml.includes('<script src="matrix.js"></script>'));
check('CTA points at the Deep Test page',
  popupJs.includes('https://syncopsstudio.web.app/services/deep-test'));
check('single-page audit injects signatures.js + stack-data.js before detector.js',
  popupJs.includes("files: ['signatures.js', 'stack-data.js', 'detector.js']"));
check('walk requests the domain permission at runtime',
  popupJs.includes('chrome.permissions.request'));
check('walk registers session content scripts (MAIN detector + bridge)',
  popupJs.includes('registerContentScripts') && popupJs.includes("world: 'MAIN'") &&
  popupJs.includes('persistAcrossSessions: false') && popupJs.includes('walk-bridge.js'));
check('walk teardown unregisters scripts and removes the permission',
  popupJs.includes('unregisterContentScripts') && popupJs.includes('chrome.permissions.remove'));
check('walk state lives in storage.session only',
  popupJs.includes('chrome.storage.session') &&
  !/chrome\.storage\.local\.set\(\s*\{[^}]*syncopsWalk/.test(popupJs));
check('popup makes no network calls',
  !/fetch\s*\(|XMLHttpRequest|WebSocket/.test(popupJs));
const detectorSrc = readFileSync(join(root, 'detector.js'), 'utf8');
check('detector makes no network calls and uses no storage',
  !/fetch\s*\(|XMLHttpRequest|WebSocket|chrome\.storage|localStorage/.test(detectorSrc));
check('detector posts its result for the walk bridge',
  detectorSrc.includes('__syncopsAudit') && detectorSrc.includes('postMessage'));
const bridgeSrc = readFileSync(join(root, 'walk-bridge.js'), 'utf8');
check('walk bridge never touches storage.local; history/branding stay in the popup (v2.1)',
  !/chrome\.storage\.local/.test(bridgeSrc) && !/pa_history|pa_branding/.test(bridgeSrc));
check('walk bridge relays into storage.session and validates the walk hosts',
  bridgeSrc.includes('chrome.storage.session') && bridgeSrc.includes('syncopsWalk') &&
  bridgeSrc.includes('walk.hosts'));

/* ---------- 3. signature engine unit checks ---------- */
section('signatures.js — library integrity');
const S = require(join(root, 'signatures.js'));
check('signature library loads in node', !!S && Array.isArray(S.SIGNATURES));
check('33 signatures shipped', S.SIGNATURES.length === 33, 'count = ' + S.SIGNATURES.length);
check('signature ids are unique',
  new Set(S.SIGNATURES.map(s => s.id)).size === S.SIGNATURES.length);
check('every signature has at least one real signal (globals, scripts or resource hosts)',
  S.SIGNATURES.every(s =>
    (s.globals || []).length + (s.scriptPatterns || []).length + (s.resourceHosts || []).length > 0));
check('every signature has a valid category',
  S.SIGNATURES.every(s =>
    ['Ad platform', 'Analytics', 'Tag manager', 'Experience & CRM', 'Consent', 'Chat'].includes(s.category)));
check('core seven preserved, in v1 order',
  JSON.stringify(S.CORE_IDS) ===
  JSON.stringify(['meta', 'google', 'tiktok', 'pinterest', 'snapchat', 'reddit', 'bing']));

function match(id, ctx) { return S.matchSignature(S.byId(id), ctx); }
const EMPTY = { globalsPresent: [], srcs: [], resourceUrls: [] };

section('signatures.js — matcher (positive + negative per signature)');
let m = match('meta', { ...EMPTY, resourceUrls: ['https://www.facebook.com/tr?id=123456&ev=PageView'] });
check('meta: network beacon proves presence + extracts the pixel ID',
  m.network && m.any && m.urlIds.includes('123456'), JSON.stringify(m));
m = match('meta', { ...EMPTY, globalsPresent: ['fbq'] });
check('meta: fbq global proves presence', m.global && m.any);
check('meta: empty page -> not found', !match('meta', EMPTY).any);

m = match('google', { ...EMPTY, resourceUrls: ['https://www.google-analytics.com/g/collect?v=2'] });
check('google: g/collect beacon proves presence', m.network && m.any);
check('google: same path on a foreign host does NOT match',
  !match('google', { ...EMPTY, resourceUrls: ['https://example.com/g/collect'] }).network);

m = match('tiktok', { ...EMPTY, srcs: ['https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=ABC123XYZ'] });
check('tiktok: loader script + sdkid extracted', m.script && m.urlIds.includes('ABC123XYZ'));

m = match('bing', { ...EMPTY, srcs: ['https://bat.bing.com/bat.js?ti=12345678'] });
check('bing: bat.js script + ti ID extracted', m.script && m.urlIds.includes('12345678'));

m = match('linkedin', { ...EMPTY, resourceUrls: ['https://px.ads.linkedin.com/collect/?pid=98765'] });
check('linkedin: collect beacon + partner ID extracted', m.network && m.urlIds.includes('98765'));
check('linkedin: a pid= on any other host is NOT attributed to LinkedIn',
  !match('linkedin', { ...EMPTY, resourceUrls: ['https://example.com/?pid=98765'] }).any);

m = match('clarity', { ...EMPTY, srcs: ['https://www.clarity.ms/tag/xyz987'] });
check('clarity: tag script + project ID extracted', m.script && m.urlIds.includes('xyz987'));

m = match('heap', { ...EMPTY, srcs: ['https://cdn.heapanalytics.com/js/heap-1234567890.js'] });
check('heap: loader script + app ID extracted', m.script && m.urlIds.includes('1234567890'));

m = match('hubspot', { ...EMPTY, srcs: ['https://js.hs-scripts.com/1234567.js'] });
check('hubspot: loader script + portal ID extracted', m.script && m.urlIds.includes('1234567'));

m = match('tawk', { ...EMPTY, srcs: ['https://embed.tawk.to/60a1b2c3d4e5f6a7b8c9d0e1/default'] });
check('tawk: embed script + property ID extracted', m.script && m.urlIds.includes('60a1b2c3d4e5f6a7b8c9d0e1'));

m = match('intercom', { ...EMPTY, srcs: ['https://widget.intercom.io/widget/abc123xy'] });
check('intercom: widget script + app ID extracted', m.script && m.urlIds.includes('abc123xy'));

m = match('klaviyo', { ...EMPTY, srcs: ['https://static.klaviyo.com/onsite/js/klaviyo.js?company_id=AbC123'] });
check('klaviyo: loader script + company ID extracted', m.script && m.urlIds.includes('AbC123'));

m = match('tealium', { ...EMPTY, srcs: ['https://tags.tiqcdn.com/utag/acme/main/prod/utag.js'] });
check('tealium: utag script + account extracted', m.script && m.urlIds.includes('acme'));

section('signatures.js — resource-host matching rules');
check('host entry matches a subdomain (omtrdc.net)',
  S.matchResourceEntry('https://acme.sc.omtrdc.net/b/ss/x', 'omtrdc.net'));
check('host/path entry matches (facebook.com/tr)',
  S.matchResourceEntry('https://www.facebook.com/tr?id=1', 'facebook.com/tr'));
check('host/path entry rejects a different path',
  !S.matchResourceEntry('https://www.facebook.com/other', 'facebook.com/tr'));
check('self-hosted file entry matches by basename (matomo.php)',
  S.matchResourceEntry('https://analytics.example.org/matomo.php?action_name=x', 'matomo.php'));
check('self-hosted file entry rejects other files',
  !S.matchResourceEntry('https://analytics.example.org/other.php', 'matomo.php'));
check('matomo: self-hosted beacon proves presence via the basename rule',
  match('matomo', { ...EMPTY, resourceUrls: ['https://analytics.example.org/matomo.php'] }).network);

section('signatures.js — Segment corroboration rule');
check('segment: window.analytics alone is too generic -> NOT found',
  !match('segment', { ...EMPTY, globalsPresent: ['analytics'] }).any);
m = match('segment', { ...EMPTY, globalsPresent: ['analytics'], srcs: ['https://cdn.segment.com/analytics.js/v1/KEY/analytics.min.js'] });
check('segment: global + Segment CDN script -> found', m.script && m.any);

/* ---------- 4. matrix builder ---------- */
section('matrix.js — coverage matrix from synthetic walk data');
const M = require(join(root, 'matrix.js'));
const walkPages = [
  {
    url: 'https://shop.example/', host: 'shop.example', auditedAt: '2026-12-02T00:00:00.000Z',
    gtm: ['GTM-TEST1'], unidentified: [],
    platforms: [
      { id: 'meta', name: 'Meta', category: 'Ad platform', eventCapable: true, ids: ['111'], events: ['PageView'] },
      { id: 'google', name: 'Google Ads & GA4', category: 'Ad platform', eventCapable: true, ids: ['G-TEST'], events: ['PageView'] },
      { id: 'onetrust', name: 'OneTrust', category: 'Consent', eventCapable: false, ids: [], events: [] }
    ]
  },
  {
    url: 'https://shop.example/product', host: 'shop.example', auditedAt: '2026-12-02T00:01:00.000Z',
    gtm: ['GTM-TEST1'], unidentified: ['cdn.unknown-widget.example'],
    platforms: [
      { id: 'meta', name: 'Meta', category: 'Ad platform', eventCapable: true, ids: ['111'], events: ['PageView', 'ViewContent', 'AddToCart'] },
      { id: 'tiktok', name: 'TikTok', category: 'Ad platform', eventCapable: true, ids: ['TT1'], events: ['ViewContent'] }
    ]
  },
  {
    url: 'https://shop.example/checkout', host: 'shop.example', auditedAt: '2026-12-02T00:02:00.000Z',
    gtm: [], unidentified: [],
    platforms: [
      { id: 'meta', name: 'Meta', category: 'Ad platform', eventCapable: true, ids: ['111'], events: ['InitiateCheckout', 'Purchase'] },
      { id: 'google', name: 'Google Ads & GA4', category: 'Ad platform', eventCapable: true, ids: ['G-TEST'], events: ['Purchase'] }
    ]
  }
];
const matrix = M.buildMatrix(walkPages);
check('matrix has the nine funnel columns in order',
  JSON.stringify(matrix.events) === JSON.stringify(M.FUNNEL_EVENTS));
check('matrix pageCount is 3', matrix.pageCount === 3);
check('rows sorted by pages found: Meta (3), Google (2), TikTok (1)',
  matrix.rows.map(r => r.id).join(',') === 'meta,google,tiktok',
  matrix.rows.map(r => r.id).join(','));
const metaRow = matrix.rows.find(r => r.id === 'meta');
check('Meta row merges events across pages',
  ['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Purchase']
    .every(ev => metaRow.eventsSeen[ev] === true) &&
  ['AddPaymentInfo', 'Lead', 'CompleteRegistration', 'Search']
    .every(ev => metaRow.eventsSeen[ev] === false),
  JSON.stringify(metaRow.eventsSeen));
const googleRow = matrix.rows.find(r => r.id === 'google');
check('Google row: PageView + Purchase only',
  googleRow.eventsSeen.PageView && googleRow.eventsSeen.Purchase && !googleRow.eventsSeen.AddToCart);
check('non-event-capable finds are kept out of the rows (OneTrust -> alsoFound)',
  matrix.alsoFound.map(r => r.id).join(',') === 'onetrust');
check('page summaries carry per-page platforms and unidentified hosts',
  matrix.pages[1].platformsFound.includes('TikTok') &&
  matrix.pages[1].unidentified.includes('cdn.unknown-widget.example'));
const matrixText = M.formatMatrixText(matrix);
const matrixLines = matrixText.split('\n');
check('text matrix carries the legend and the not-visited honesty line',
  matrixText.includes('PV = PageView') && matrixText.includes('CR = CompleteRegistration') &&
  matrixText.includes('steps not visited are not audited'));
const tableLines = matrixLines.slice(2, 6); /* header + Meta + Google + TikTok rows */
check('text matrix table lines are exactly aligned (equal width)',
  tableLines.length === 4 && tableLines.every(l => l.length === tableLines[0].length),
  tableLines.map(l => l.length).join(','));
check('text matrix header is exact',
  tableLines[0] === 'Platform' + ' '.repeat(9) + 'PV VC AC IC AP PU LD CR SE ',
  JSON.stringify(tableLines[0]));
check('text matrix Meta row is exact',
  tableLines[1] === 'Meta' + ' '.repeat(13) + '✓  ✓  ✓  ✓  —  ✓  —  —  —  ',
  JSON.stringify(tableLines[1]));
check('empty walk -> no rows, honest placeholder line',
  M.formatMatrixText(M.buildMatrix([])).includes('No event-capable platform was found'));

section('matrix.js — Shopify checkout sandbox pages are excluded, not counted missing');
const sandboxWalk = [
  {
    url: 'https://shop.example/', host: 'shop.example', auditedAt: '2026-12-02T00:00:00.000Z',
    gtm: [], unidentified: [],
    platforms: [
      { id: 'meta', name: 'Meta', category: 'Ad platform', eventCapable: true, ids: ['111'], events: ['PageView'] }
    ]
  },
  {
    url: 'https://shop.example/checkouts/abc123/thank_you', host: 'shop.example',
    auditedAt: '2026-12-02T00:01:00.000Z', gtm: [], unidentified: [],
    checkoutSandbox: true, platforms: []
  }
];
const sbMatrix = M.buildMatrix(sandboxWalk);
check('sandbox page creates no rows and does not count as a page where Meta is missing',
  sbMatrix.rows.length === 1 && sbMatrix.rows[0].id === 'meta' &&
  sbMatrix.rows[0].pagesFound === 1,
  JSON.stringify(sbMatrix.rows));
check('sandboxPageCount is 1 and pageCount still counts the visited page',
  sbMatrix.sandboxPageCount === 1 && sbMatrix.pageCount === 2,
  'sandbox=' + sbMatrix.sandboxPageCount + ' pages=' + sbMatrix.pageCount);
check('the sandbox page stays in the page list, flagged',
  sbMatrix.pages[1].checkoutSandbox === true &&
  sbMatrix.pages[1].platformsFound.length === 0,
  JSON.stringify(sbMatrix.pages[1]));
check('text matrix names the exclusion (never "missing")',
  M.formatMatrixText(sbMatrix).includes('Web Pixels sandboxes') &&
  M.formatMatrixText(sbMatrix).includes('excluded from the matrix'),
  M.formatMatrixText(sbMatrix));
check('a walk of ONLY a sandbox page has no rows and says so',
  (() => {
    const m = M.buildMatrix([sandboxWalk[1]]);
    return m.rows.length === 0 && m.sandboxPageCount === 1 &&
      M.formatMatrixText(m).includes('Web Pixels sandboxes');
  })());
check('an ordinary checkout URL without the flag still feeds the matrix',
  M.buildMatrix(walkPages).sandboxPageCount === 0);
const bridgeJs = readFileSync(join(root, 'walk-bridge.js'), 'utf8');
check('walk-bridge.js flags checkout sandbox pages in the stored record',
  bridgeJs.includes('checkoutSandbox') && bridgeJs.includes('isCheckoutSandbox') &&
  bridgeJs.includes('/checkouts/'));

/* ---------- 5. detector against fixtures (vm + DOM stub) ---------- */

const signaturesSrc = readFileSync(join(root, 'signatures.js'), 'utf8');

function runFixture(file) {
  const html = readFileSync(join(root, 'test', file), 'utf8');
  const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]);
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const scriptEls = srcs.map(src => ({ src }));
  const documentStub = {
    getElementsByTagName: tag => (tag === 'script' ? scriptEls : []),
    scripts: scriptEls
  };
  const sandbox = { console, URL };
  sandbox.window = sandbox;
  sandbox.document = documentStub;
  sandbox.location = { hostname: 'fixture.local', href: 'https://fixture.local/' + file };
  vm.createContext(sandbox);
  inline.forEach(code => vm.runInContext(code, sandbox, { filename: file }));
  vm.runInContext(signaturesSrc, sandbox, { filename: 'signatures.js' });
  vm.runInContext(detectorSrc, sandbox, { filename: 'detector.js' });
  return sandbox.__SYNCOPS_AUDIT_RESULT__;
}

function channel(result, key) {
  return result.channels.find(c => c.key === key);
}
function tag(result, id) {
  return result.tags.find(t => t.id === id);
}
function groupIds(ch, label) {
  const g = (ch.groups || []).find(g => g.label === label);
  return g ? g.ids : [];
}

section('fixture.html — all seven channels + Meta duplicate (v1 expectations)');
const r1 = runFixture('fixture.html');
check('no detector error', !r1.error, r1.error);
check('coverage is 7 of 7', r1.coverage.found === 7 && r1.coverage.total === 7,
  JSON.stringify(r1.coverage));
const meta = channel(r1, 'meta');
check('Meta found with the fake ID', meta.found && meta.ids.includes('111111111111111'));
check('Meta duplicate warning fires ("installed twice")',
  meta.warnings.some(w => w.includes('installed twice')), JSON.stringify(meta.warnings));
check('Meta events seen: PageView, ViewContent, AddToCart',
  ['PageView', 'ViewContent', 'AddToCart'].every(e => meta.events.includes(e)),
  JSON.stringify(meta.events));
check('Meta tag proved by the global signal', tag(r1, 'meta').signals.global === true);
const google = channel(r1, 'google');
check('Google found', google.found);
check('GA4 ID reported separately', groupIds(google, 'GA4').includes('G-FAKE12345'));
check('Google Ads ID reported separately', groupIds(google, 'Google Ads').includes('AW-FAKE67890'));
check('Google events seen: PageView, Purchase',
  ['PageView', 'Purchase'].every(e => google.events.includes(e)), JSON.stringify(google.events));
const tiktok = channel(r1, 'tiktok');
check('TikTok found with sdkid', tiktok.found && tiktok.ids.includes('CTIKTOKFAKE123'));
check('TikTok events mapped: ViewContent, Purchase (CompletePayment)',
  ['ViewContent', 'Purchase'].every(e => tiktok.events.includes(e)), JSON.stringify(tiktok.events));
const pin = channel(r1, 'pinterest');
check('Pinterest found with tag ID', pin.found && pin.ids.includes('1234567890123'));
check('Pinterest events mapped: PageView (pagevisit), Purchase (checkout)',
  ['PageView', 'Purchase'].every(e => pin.events.includes(e)), JSON.stringify(pin.events));
const snap = channel(r1, 'snapchat');
check('Snapchat found with pixel ID',
  snap.found && snap.ids.includes('00000000-1111-2222-3333-444444444444'));
check('Snapchat events mapped: PageView, AddToCart',
  ['PageView', 'AddToCart'].every(e => snap.events.includes(e)), JSON.stringify(snap.events));
const reddit = channel(r1, 'reddit');
check('Reddit found with pixel ID', reddit.found && reddit.ids.includes('t2_fake_reddit'));
check('Reddit events mapped: PageView (PageVisit), Lead',
  ['PageView', 'Lead'].every(e => reddit.events.includes(e)), JSON.stringify(reddit.events));
const bing = channel(r1, 'bing');
check('Bing UET found with ti ID from script src', bing.found && bing.ids.includes('87654321'));
check('Bing event mapped: PageView', bing.events.includes('PageView'));
check('GTM bonus row: GTM-FAKE123 container', r1.gtm.containers.includes('GTM-FAKE123'));
check('GTM bonus row: dataLayer present', r1.gtm.dataLayerPresent === true);
check('tag coverage: 7 of 33 signatures on this page',
  r1.tagCoverage.found === 7 && r1.tagCoverage.total === 33, JSON.stringify(r1.tagCoverage));
check('limitations stated, incl. the not-visited line (4 in v2)',
  Array.isArray(r1.limitations) && r1.limitations.length === 4 &&
  r1.limitations.some(l => l.includes('not visited')));
check('unidentified: the fake script host is listed, never named',
  JSON.stringify(r1.unidentified) === JSON.stringify(['example.invalid']),
  JSON.stringify(r1.unidentified));

section('fixture-ga4-gtm.html — GA4 + GTM only (v1 expectations)');
const r2 = runFixture('fixture-ga4-gtm.html');
check('no detector error', !r2.error, r2.error);
check('coverage is 1 of 7', r2.coverage.found === 1, JSON.stringify(r2.coverage));
check('Google found with G-ONLYGA4',
  channel(r2, 'google').found && groupIds(channel(r2, 'google'), 'GA4').includes('G-ONLYGA4'));
for (const key of ['meta', 'tiktok', 'pinterest', 'snapchat', 'reddit', 'bing']) {
  check(key + ' correctly NOT found', channel(r2, key).found === false);
}
check('GTM bonus row: GTM-ONLYGTM container', r2.gtm.containers.includes('GTM-ONLYGTM'));
check('tag coverage: 1 of 33 signatures',
  r2.tagCoverage.found === 1 && r2.tagCoverage.total === 33, JSON.stringify(r2.tagCoverage));

section('fixture-network.html — v2: network-only pixels, new platforms, unidentified');
const r3 = runFixture('fixture-network.html');
check('no detector error', !r3.error, r3.error);
const metaNet = tag(r3, 'meta');
check('Meta found from the resource log ALONE (network signal, no global, no script)',
  metaNet.found && metaNet.signals.network === true &&
  metaNet.signals.global === false && metaNet.signals.script === false,
  JSON.stringify(metaNet.signals));
check('Meta pixel ID extracted from the beacon URL', metaNet.ids.includes('999888777'));
const ttNet = tag(r3, 'tiktok');
check('TikTok found from the resource log alone',
  ttNet.found && ttNet.signals.network === true && ttNet.signals.global === false);
const bingNet = tag(r3, 'bing');
check('Bing UET found from the resource log alone, honestly without an ID',
  bingNet.found && bingNet.signals.network === true && bingNet.ids.length === 0,
  JSON.stringify(bingNet.ids));
check('Google found from the g/collect beacon', tag(r3, 'google').found &&
  tag(r3, 'google').signals.network === true);
const tw = tag(r3, 'twitter');
check('X (Twitter) found with pixel ID from the twq config call',
  tw.found && tw.ids.includes('tw-abc123'));
check('X events are never mapped (opaque IDs) — events list stays empty',
  Array.isArray(tw.events) && tw.events.length === 0);
const li = tag(r3, 'linkedin');
check('LinkedIn found with partner ID from the global array',
  li.found && li.ids.includes('1234567'));
const matomo = tag(r3, 'matomo');
check('Matomo found with site ID from _paq setSiteId',
  matomo.found && matomo.ids.includes('7'));
check('Matomo events mapped: PageView, Purchase (trackEcommerceOrder)',
  ['PageView', 'Purchase'].every(e => matomo.events.includes(e)), JSON.stringify(matomo.events));
const klaviyo = tag(r3, 'klaviyo');
check('Klaviyo events mapped: ViewContent (Viewed Product), Purchase (Placed Order)',
  klaviyo.found && ['ViewContent', 'Purchase'].every(e => klaviyo.events.includes(e)),
  JSON.stringify(klaviyo.events));
const clarity = tag(r3, 'clarity');
check('Clarity found with project ID from the tag script',
  clarity.found && clarity.ids.includes('abc123def'));
const hotjar = tag(r3, 'hotjar');
check('Hotjar found with site ID from _hjSettings',
  hotjar.found && hotjar.ids.includes('424242'));
check('OneTrust found from its global', tag(r3, 'onetrust').found &&
  tag(r3, 'onetrust').signals.global === true);
check('Usercentrics found from its loader script', tag(r3, 'usercentrics').found &&
  tag(r3, 'usercentrics').signals.script === true);
const tawk = tag(r3, 'tawk');
check('Tawk.to found with property ID from the embed script',
  tawk.found && tawk.ids.includes('60a1b2c3d4e5f6a7b8c9d0e1'));
check('core coverage on the network fixture is 4 of 7 (Meta, Google, TikTok, Bing)',
  r3.coverage.found === 4, JSON.stringify(r3.coverage));
check('tag coverage on the network fixture is 13 of 33',
  r3.tagCoverage.found === 13, JSON.stringify(r3.tagCoverage) + ' found: ' +
  r3.tags.filter(t => t.found).map(t => t.id).join(','));
check('unidentified: the unknown widget host is listed by hostname only',
  r3.unidentified.includes('cdn.unknown-widget.example'), JSON.stringify(r3.unidentified));
check('unidentified: matched signature hosts are NOT listed',
  !r3.unidentified.includes('www.facebook.com') && !r3.unidentified.includes('www.clarity.ms'));

/* ---------- summary ---------- */
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
