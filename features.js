/*
 * SyncOps Pixel Auditor — feature registry + entitlement reader (v3.2).
 *
 * Design: MONETIZATION-SYSTEM-DESIGN-2026-12-05.md (design v2 — the
 * owner's correction: NO hardcoded pro system). The console is the only
 * source of truth for plans, prices and feature control; this file
 * knows NOTHING about plans. It carries only the stable IDs of the
 * features the product ships, plus a reader that answers one question —
 * has(id) — by resolving, in order:
 *
 *   1. the local license entitlement (a plain object the future
 *      license module will set after verifying a key; empty today),
 *   2. the console config cache (a plain object the future config
 *      fetch will supply: plans + feature matrix + enforcement +
 *      default plan, all owner-defined data; null today),
 *   3. DEFAULT TRUE.
 *
 * Fail-open is absolute: no config, a malformed config, enforcement
 * absent or off, an unknown feature id — every one of those answers
 * TRUE. Nothing in this file can lock the free product. Config and
 * entitlement live in memory only in this scaffold; there is no
 * network code, no storage and no chrome API here — the fetch and
 * license modules ship only when the owner creates plans in the
 * console and flips enforcement on.
 *
 * House style mirrors signatures.js / quality.js: one IIFE, a
 * SyncOpsFeatures global, and module.exports for Node.
 */
(function (global) {
  'use strict';

  /* ---------- the registry: feature IDs only ----------
   *
   * Every user-facing feature the product ships today, as a stable ID
   * plus a human label (the label is what the console's feature matrix
   * shows). There is deliberately NO plan field: which plan includes
   * which feature is the owner's console decision, expressed in the
   * config data below — never in code. */
  var FEATURES = [
    { id: 'audit',                 label: 'Single-page tag audit' },
    { id: 'profiler',              label: 'Tech-stack profiler (261 technologies)' },
    { id: 'side_panel',            label: 'Side-panel workspace' },
    { id: 'funnel_walk',           label: 'Funnel walk (multi-page recording)' },
    { id: 'live_watcher',          label: 'Live event watcher' },
    { id: 'consent_test',          label: 'Guided reject-all consent test' },
    { id: 'payload_validator',     label: 'Purchase / checkout payload validator' },
    { id: 'consent_decode',        label: 'Consent Mode v2 decoder' },
    { id: 'health_score',          label: 'Tracking health score (published rubric)' },
    { id: 'history',               label: 'Local audit history' },
    { id: 'history_diff',          label: 'Before / after history diff' },
    { id: 'history_export_import', label: 'History export / import (JSON)' },
    { id: 'client_report',         label: 'White-label client report' },
    { id: 'dark_mode',             label: 'Dark mode' },
    { id: 'reminders',             label: 'Re-check reminders' },
    { id: 'pii_scan',              label: 'PII leak scan (names the field, never the value)' },
    { id: 'dedup_check',           label: 'Event deduplication readiness check' },
    { id: 'datalayer_timeline',    label: 'dataLayer timeline' },
    { id: 'fix_library',           label: 'Fix library (step-by-step repairs)' }
  ];

  var byId = {};
  FEATURES.forEach(function (f) { byId[f.id] = f; });

  /* ---------- runtime state (in-memory only) ----------
   *
   * Both objects are null in the shipped product and stay null until
   * the future config/license modules exist. Expected shapes, for the
   * day they land — plan NAMES are arbitrary owner-chosen strings and
   * are never enumerated anywhere in code:
   *
   *   config      { enforcement: bool, defaultPlan: '<name>',
   *                 plans: { '<name>': { features: [featureIds] } } }
   *   entitlement { plan: '<name>' }  (plus whatever the license
   *                 module adds: expiry, key id — the reader ignores
   *                 everything except .plan) */
  var config = null;
  var entitlement = null;

  /* A config only counts as loaded when it is structurally sane.
   * Anything else — a string, a number, enforcement claimed with no
   * usable plans map or default plan — is malformed, and malformed
   * means fail-open. */
  function configIsUsable() {
    if (!config || typeof config !== 'object' || Array.isArray(config)) return false;
    if (config.enforcement !== true) return true; /* usable, simply not enforcing */
    if (!config.plans || typeof config.plans !== 'object' || Array.isArray(config.plans)) return false;
    if (typeof config.defaultPlan !== 'string') return false;
    var dp = config.plans[config.defaultPlan];
    if (!dp || !Array.isArray(dp.features)) return false;
    return true;
  }

  /* Does the named plan (looked up in the config data) include id? */
  function planIncludes(planName, id) {
    if (!configIsUsable() || typeof planName !== 'string') return false;
    var plan = config.plans[planName];
    if (!plan || !Array.isArray(plan.features)) return false;
    return plan.features.indexOf(id) >= 0;
  }

  /* has(id) — the one question feature entry-points ask.
   *
   * Resolution order: unknown id → true (a typo can never lock the
   * free product); no usable config → true; enforcement absent/off in
   * the config → true. Only a usable config WITH enforcement on can
   * ever answer false, and then the feature is allowed iff the
   * config's default plan includes it OR the local entitlement's plan
   * includes it. */
  function has(id) {
    if (!byId[id]) return true;
    if (!configIsUsable()) return true;
    if (config.enforcement !== true) return true;
    if (planIncludes(config.defaultPlan, id)) return true;
    if (entitlement && typeof entitlement === 'object' &&
        planIncludes(entitlement.plan, id)) return true;
    return false;
  }

  /* isEnforced() — true only when a usable console config with
   * enforcement on is loaded. False in the shipped product. */
  function isEnforced() {
    return configIsUsable() && config.enforcement === true;
  }

  /* list() — a defensive copy of the registry (IDs + labels only),
   * for the console matrix / tests to read without mutating the
   * shipped data. */
  function list() {
    return FEATURES.map(function (f) {
      return { id: f.id, label: f.label };
    });
  }

  /* ---------- TEST-ONLY hooks ----------
   * _setConfig / _setEntitlement / _reset exist so the Node checks can
   * exercise the reader's future semantics (console config + license
   * entitlement) without any shipped code path ever calling them. No
   * popup/panel/report code calls these; grep is the proof. The future
   * config-fetch and license modules are the intended real writers. */
  function _setConfig(obj) { config = obj; }
  function _setEntitlement(obj) { entitlement = obj; }
  function _reset() { config = null; entitlement = null; }

  var api = {
    has: has,
    list: list,
    isEnforced: isEnforced,
    _setConfig: _setConfig,
    _setEntitlement: _setEntitlement,
    _reset: _reset
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.SyncOpsFeatures = api;
})(typeof window !== 'undefined' ? window : this);
