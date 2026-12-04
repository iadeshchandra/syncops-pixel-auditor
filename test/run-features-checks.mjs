/*
 * SyncOps Pixel Auditor — v3.2 entitlement-reader checks (node, no
 * dependencies).
 *
 * Covers features.js (MONETIZATION-SYSTEM-DESIGN-2026-12-05.md,
 * design v2 — the owner's correction: NO hardcoded pro system):
 *   - the registry is feature IDs + labels ONLY: the 19 current
 *     features, no plan field, no plan ladder, no pre-baked "future
 *     candidate" flags — plans are the console's business, never the
 *     extension's;
 *   - shipped state: no config, no entitlement → has() is true for
 *     every feature AND for unknown ids, and isEnforced() is false;
 *   - the reader's future semantics, exercised only through the
 *     test-only hooks with a SYNTHETIC console config (plan names are
 *     arbitrary owner-chosen strings the code has never seen):
 *     enforcement on → a feature is allowed iff the config's default
 *     plan includes it OR the local entitlement's plan includes it;
 *   - fail-open is absolute: enforcement off/absent, and every kind of
 *     malformed config, answers true;
 *   - wiring: popup.html / panel.html load features.js before the main
 *     scripts, the three scaffold guards sit at real call sites, and
 *     no shipped UI calls the test-only hooks;
 *   - manifest version is 3.2.0;
 *   - features.js itself is pure: no network, no storage, no chrome.
 *
 * The pre-existing suites are the regression lines and run separately.
 *
 * Run: node test/run-features-checks.mjs   (exit code 0 = all passed)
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

const F = require(join(root, 'features.js'));
check('features.js loads with the SyncOpsFeatures API',
  F && typeof F.has === 'function' && typeof F.list === 'function' &&
  typeof F.isEnforced === 'function');

/* ---------- 1. the registry: IDs + labels, NO plan data ---------- */
section('registry — feature IDs only, no hardcoded plans');
const CURRENT = [
  'audit', 'profiler', 'side_panel', 'funnel_walk', 'live_watcher',
  'consent_test', 'payload_validator', 'consent_decode', 'health_score',
  'history', 'history_diff', 'history_export_import', 'client_report',
  'dark_mode', 'reminders', 'pii_scan', 'dedup_check',
  'datalayer_timeline', 'fix_library'
];
const registry = F.list();
check('registry is exactly the ' + CURRENT.length + ' current features',
  registry.length === CURRENT.length &&
  CURRENT.every(id => registry.some(f => f.id === id)),
  'have: ' + registry.map(f => f.id).join(','));
check('registry has no duplicate ids',
  new Set(registry.map(f => f.id)).size === registry.length);
check('every registry row is {id, label} and nothing else (no plan field)',
  registry.every(f => {
    const keys = Object.keys(f).sort();
    return keys.length === 2 && keys[0] === 'id' && keys[1] === 'label' &&
      typeof f.label === 'string' && f.label.length > 0;
  }));
check('list() is a defensive copy (mutating it cannot rewrite the registry)',
  (() => { const c = F.list(); c[0].id = 'hacked'; c.length = 0; return F.list().length === CURRENT.length && F.has('audit') === true; })());

const featuresSrc = readFileSync(join(root, 'features.js'), 'utf8');
check("features.js source contains no 'agency' and no plan ladder",
  !featuresSrc.includes('agency') && !/\bPLANS\b/.test(featuresSrc) &&
  !/planOf/.test(featuresSrc));
check('features.js source carries none of the removed "pro candidate" flags',
  ['scheduled_rechecks', 'multi_client_workspaces', 'team_seats',
   'bulk_export', 'api_access', 'priority_dataset_updates']
    .every(id => !featuresSrc.includes(id)));
check('the API exposes no plan data (no PLANS / planOf / activePlan)',
  F.PLANS === undefined && F.planOf === undefined && F.activePlan === undefined);

/* ---------- 2. shipped state: no config, no entitlement ---------- */
section('shipped state — no config loaded, everything on');
check('isEnforced() is false today', F.isEnforced() === false);
check('has() is true for every registered feature',
  registry.every(f => F.has(f.id) === true));
check('has() is true for an UNKNOWN id (fail-open: a typo never locks the free product)',
  F.has('no_such_feature') === true && F.has('') === true && F.has(undefined) === true);

/* ---------- 3. future semantics via the test-only hooks ---------- */
section('synthetic console config — the reader obeys DATA, not code');
const ALL_IDS = registry.map(f => f.id);
F._setConfig({
  enforcement: true,
  defaultPlan: 'starter',
  plans: {
    'starter': { features: ['audit'] },
    'studio-x': { features: ALL_IDS.slice() }
  }
});
check('enforcement on: isEnforced() is true', F.isEnforced() === true);
check('a feature in the DEFAULT plan is allowed', F.has('audit') === true);
check('a feature outside the default plan is denied without an entitlement',
  F.has('funnel_walk') === false && F.has('client_report') === false);
check('an unknown id still fails open under enforcement', F.has('no_such_feature') === true);
F._setEntitlement({ plan: 'studio-x' });
check('after _setEntitlement({plan:"studio-x"}), its features unlock',
  F.has('funnel_walk') === true && F.has('client_report') === true);
F._setEntitlement({ plan: 'no-such-plan' });
check('an entitlement naming a plan the config does not define adds nothing',
  F.has('funnel_walk') === false && F.has('audit') === true);
F._setEntitlement(null);
F._setConfig({ enforcement: false, defaultPlan: 'starter', plans: { 'starter': { features: ['audit'] } } });
check('enforcement OFF in config: everything allowed again, isEnforced() false',
  F.isEnforced() === false && F.has('funnel_walk') === true);
F._reset();
check('_reset restores the shipped state (no config, not enforced, all allowed)',
  F.isEnforced() === false && registry.every(f => F.has(f.id) === true));

/* ---------- 4. fail-open on malformed config ---------- */
section('malformed config — fail-open is absolute');
const MALFORMED = [
  ['a bare string', 'not-a-config'],
  ['a number', 42],
  ['an array', []],
  ['enforcement claimed but no plans map', { enforcement: true }],
  ['enforcement claimed but no defaultPlan', { enforcement: true, plans: { x: { features: ['audit'] } } }],
  ['enforcement claimed but defaultPlan not in plans', { enforcement: true, defaultPlan: 'ghost', plans: { x: { features: ['audit'] } } }],
  ['enforcement claimed but default plan has no features array', { enforcement: true, defaultPlan: 'x', plans: { x: {} } }]
];
for (const [label, bad] of MALFORMED) {
  F._setConfig(bad);
  check('malformed config (' + label + ') → has() true, isEnforced() false',
    F.has('audit') === true && F.has('funnel_walk') === true && F.isEnforced() === false);
}
F._setEntitlement({ plan: 'studio-x' });
check('an entitlement on its own (no config) changes nothing',
  F.has('funnel_walk') === true && F.isEnforced() === false);
F._reset();

/* ---------- 5. wiring ---------- */
section('wiring — loaded before the main scripts, guards at real call sites');
const popupHtml = readFileSync(join(root, 'popup.html'), 'utf8');
const panelHtml = readFileSync(join(root, 'panel.html'), 'utf8');
check('popup.html loads features.js before popup.js',
  popupHtml.includes('<script src="features.js"></script>') &&
  popupHtml.indexOf('features.js') < popupHtml.indexOf('popup.js'));
check('panel.html loads features.js before panel.js',
  panelHtml.includes('<script src="features.js"></script>') &&
  panelHtml.indexOf('features.js') < panelHtml.indexOf('panel.js'));
const popupJs = readFileSync(join(root, 'popup.js'), 'utf8');
const panelJs = readFileSync(join(root, 'panel.js'), 'utf8');
check('popup.js guards the funnel-walk start on funnel_walk',
  popupJs.includes("window.SyncOpsFeatures.has('funnel_walk')"));
check('popup.js guards the client report on client_report',
  popupJs.includes("window.SyncOpsFeatures.has('client_report')"));
check('panel.js guards history export on history_export_import',
  panelJs.includes("window.SyncOpsFeatures.has('history_export_import')"));
check('no shipped UI calls the test-only hooks',
  !/_setConfig|_setEntitlement|_reset\(/.test(popupJs) &&
  !/_setConfig|_setEntitlement|_reset\(/.test(panelJs));

/* ---------- 6. manifest + purity ---------- */
section('manifest + features.js purity');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
check('manifest version is 3.2.0', manifest.version === '3.2.0', manifest.version);
check('features.js makes no network calls and uses no storage or chrome APIs',
  !/fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|chrome\.|localStorage|sessionStorage/.test(featuresSrc));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed === 0 ? 0 : 1);
