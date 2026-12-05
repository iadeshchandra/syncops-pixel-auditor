/*
 * Pixel Lens by SyncOps — client report page (v2.1).
 *
 * Renders one audit as a clean, printable, white-labelled report.
 * Data sources (chrome.storage.local, this device only):
 *   - pa_report_payload : set by the popup before opening this page
 *                         ({audit, issues, score, consent, dedup, savedAt})
 *   - pa_history        : with ?history=<index>, that saved entry is used
 *   - pa_branding       : {name, business} — the user's own white-label
 *                         details, edited at the top of this page.
 *
 * Everything derived from a page (hostnames, URLs, IDs, event names) is
 * rendered with textContent only — never innerHTML. No network calls.
 */
'use strict';

var Q = (typeof window !== 'undefined' && window.SyncOpsQuality) || null;
var FUNNEL_EVENTS = ['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout',
  'AddPaymentInfo', 'Purchase', 'Lead', 'CompleteRegistration', 'Search'];
var CONSENT_KEYS = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
var DEEP_TEST_URL = 'https://syncopsstudio.web.app/services/deep-test';

function $(id) { return document.getElementById(id); }

function el(tag, className, text) {
  var node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function qCall(fn) {
  try { return fn(); } catch (e) { return null; }
}

function sigName(audit, sigId) {
  var all = ((audit && audit.tags) || []).concat((audit && audit.channels) || []);
  for (var i = 0; i < all.length; i++) {
    if ((all[i].id || all[i].key) === sigId) return all[i].name || sigId;
  }
  return sigId;
}

function storageGet(keys, cb) {
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
    cb({});
    return;
  }
  chrome.storage.local.get(keys, function (items) {
    void chrome.runtime.lastError;
    cb(items || {});
  });
}

/* ---------- branding (white-label, the user's own details) ---------- */

function applyBranding(branding) {
  var name = (branding && branding.name) || '';
  var business = (branding && branding.business) || '';
  $('brandName').value = name;
  $('brandBusiness').value = business;
  var parts = [];
  if (name) parts.push('Prepared by ' + name);
  if (business) parts.push(business);
  $('preparedPrint').textContent = parts.join(' · ');
}

function wireBranding() {
  var save = function () {
    var branding = { name: $('brandName').value.trim(), business: $('brandBusiness').value.trim() };
    applyBranding(branding);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ pa_branding: branding }, function () {
        void chrome.runtime.lastError;
      });
    }
  };
  $('brandName').addEventListener('change', save);
  $('brandBusiness').addEventListener('change', save);
  $('brandName').addEventListener('input', function () { applyBranding({ name: $('brandName').value, business: $('brandBusiness').value }); });
  $('brandBusiness').addEventListener('input', function () { applyBranding({ name: $('brandName').value, business: $('brandBusiness').value }); });
}

/* ---------- rendering ---------- */

function renderMeta(audit) {
  $('metaHost').textContent = audit.host || 'unknown';
  $('metaUrl').textContent = audit.url || '';
  $('metaDate').textContent = audit.auditedAt
    ? new Date(audit.auditedAt).toLocaleString() : '—';
  var shopify = (Q && typeof Q.shopifyCheck === 'function')
    ? qCall(function () { return Q.shopifyCheck(audit, []); }) : null;
  var isSandbox = !!(shopify && shopify.checkoutSandbox);
  var cov = isSandbox
    ? 'Shopify checkout sandbox — ad pixels run in a Web Pixels iframe this audit cannot see, so channel counts are not meaningful here.'
    : (audit.coverage
      ? audit.coverage.found + ' of ' + audit.coverage.total + ' core channels found'
      : '—');
  if (!isSandbox && audit.tagCoverage) {
    cov += ' · ' + audit.tagCoverage.found + ' of ' + audit.tagCoverage.total + ' known tags overall';
  }
  $('metaCoverage').textContent = cov;
}

function renderScore(score) {
  var section = $('scoreSection');
  if (!score) { section.hidden = true; return; }
  section.hidden = false;
  $('scoreNum').textContent = String(score.score);
  $('scoreGrade').textContent = score.grade || '';
  var bd = $('scoreBreakdown');
  bd.textContent = '';
  (score.breakdown || []).forEach(function (line) {
    var row = el('div', 'score-row');
    row.appendChild(el('span', null, line.label));
    if (line.note) row.appendChild(el('span', 'note-inline', '— ' + line.note));
    row.appendChild(el('span', 'pts', line.points + ' / ' + line.max));
    bd.appendChild(row);
  });
  var rubric = $('rubricList');
  rubric.textContent = '';
  var rules = (Q && Q.RUBRIC) || [];
  if (rules.length === 0) {
    rubric.appendChild(el('p', 'note', 'The scoring rubric ships with the extension\'s quality engine.'));
  }
  rules.forEach(function (r) {
    var row = el('div', 'rubric-row');
    row.appendChild(el('span', null, r.rule));
    row.appendChild(el('span', 'pts', r.points + ' pts'));
    rubric.appendChild(row);
  });
}

function tagIds(tag) {
  var ids = [];
  (tag.groups || []).forEach(function (g) {
    (g.ids || []).forEach(function (id) { ids.push(g.label + ': ' + id); });
  });
  if (ids.length === 0 && tag.ids && tag.ids.length > 0) ids = tag.ids.slice();
  return ids;
}

function renderTags(audit) {
  var body = $('tagsBody');
  body.textContent = '';
  var tags = (audit.tags || []).filter(function (t) { return t.found; });
  if (tags.length === 0 && audit.channels) {
    tags = audit.channels.filter(function (c) { return c.found; });
  }
  tags.forEach(function (t) {
    var tr = el('tr');
    tr.appendChild(el('td', null, t.name));
    tr.appendChild(el('td', null, t.category || 'Ad platform'));
    tr.appendChild(el('td', 'ids', tagIds(t).join(', ') || '—'));
    tr.appendChild(el('td', null, (t.events && t.events.length > 0) ? t.events.join(', ') : '—'));
    body.appendChild(tr);
  });
  if (tags.length === 0) {
    var tr = el('tr');
    var td = el('td', null, 'No known tags were found on this page.');
    td.colSpan = 4;
    tr.appendChild(td);
    body.appendChild(tr);
  }
  var missing = (audit.channels || []).filter(function (c) { return !c.found; });
  var repShopify = (Q && typeof Q.shopifyCheck === 'function')
    ? qCall(function () { return Q.shopifyCheck(audit, []); }) : null;
  var repSandbox = !!(repShopify && repShopify.checkoutSandbox);
  $('notFoundLine').textContent = repSandbox
    ? (repShopify.sandboxNote ||
      'Shopify checkout sandbox — pixels run in a Web Pixels iframe this audit cannot see, so "not found" does not apply on this page.')
    : (missing.length > 0
      ? 'Core channels not found: ' + missing.map(function (c) { return c.name; }).join(', ') + '.'
      : '');
  $('gtmLine').textContent = audit.gtm
    ? 'Google Tag Manager: ' +
      (audit.gtm.containers && audit.gtm.containers.length > 0
        ? audit.gtm.containers.join(', ')
        : 'no container found') +
      (audit.gtm.dataLayerPresent ? ' · dataLayer present' : ' · no dataLayer')
    : '';
  $('unidentifiedLine').textContent = audit.unidentified && audit.unidentified.length > 0
    ? 'Unidentified third-party scripts (loaded by the page, not in our signature library — listed by host, never guessed): ' +
      audit.unidentified.join(', ')
    : '';
}

/* v3.1: tags whose script is on the page but which never ran — likely
 * blocked (ad blocker / consent hold) or failed to load. Not counted as
 * found. Guarded: engine absent or empty → the block stays hidden. */
function renderBlocked(audit) {
  var block = $('blockedBlock');
  var list = $('blockedList');
  if (!block || !list) return;
  list.textContent = '';
  var entries = (Q && typeof Q.blockedTags === 'function')
    ? (qCall(function () { return Q.blockedTags(audit); }) || []) : [];
  var shown = 0;
  (Array.isArray(entries) ? entries : []).forEach(function (e) {
    if (!e || !e.sigId) return;
    var li = el('li');
    li.appendChild(el('span', 'blocked-name', sigName(audit, e.sigId)));
    if (e.reason) li.appendChild(el('span', null, ' — ' + String(e.reason)));
    list.appendChild(li);
    shown++;
  });
  block.hidden = shown === 0;
}

function renderEvents(audit) {
  var head = $('eventsHead');
  head.textContent = '';
  head.appendChild(el('th', null, 'Platform'));
  FUNNEL_EVENTS.forEach(function (ev) { head.appendChild(el('th', null, ev)); });
  var body = $('eventsBody');
  body.textContent = '';
  var rows = (audit.tags || []).filter(function (t) {
    return t.found && t.events && t.events.length > 0;
  });
  if (rows.length === 0) {
    var tr = el('tr');
    var td = el('td', null, 'No platform events were observed during the visit.');
    td.colSpan = FUNNEL_EVENTS.length + 1;
    tr.appendChild(td);
    body.appendChild(tr);
    return;
  }
  rows.forEach(function (t) {
    var tr = el('tr');
    tr.appendChild(el('td', null, t.name));
    FUNNEL_EVENTS.forEach(function (ev) {
      var seen = t.events.indexOf(ev) >= 0;
      tr.appendChild(el('td', seen ? 'yes' : 'no', seen ? '✓' : '—'));
    });
    body.appendChild(tr);
  });
}

function renderPayload(audit, issues) {
  var list = $('payloadList');
  list.textContent = '';
  /* Same earned-line rule as popup/panel: "look complete" only when at
   * least one purchase/checkout event was observed and no issue was
   * raised; zero observed purchases means "nothing to validate yet". */
  var observed = 0;
  if (Q && typeof Q.purchaseEventsObserved === 'function') {
    observed = qCall(function () { return Q.purchaseEventsObserved(audit); }) || 0;
  }
  var emptyEl = $('payloadEmpty');
  if (issues.length > 0) {
    emptyEl.hidden = true;
  } else if (observed > 0) {
    emptyEl.hidden = false;
    emptyEl.textContent = 'Purchase and checkout payloads look complete on this page.';
  } else {
    emptyEl.hidden = false;
    emptyEl.textContent = 'No purchase or checkout event was observed on this page — nothing to validate yet. Audit the thank-you page after a test order.';
  }
  issues.forEach(function (issue) {
    var li = el('li');
    var sev = String(issue.severity || 'low').toLowerCase();
    if (sev === 'error') sev = 'high';
    if (sev === 'warn') sev = 'medium';
    li.appendChild(el('span', 'sev sev-' + (sev === 'high' || sev === 'medium' ? sev : 'low'),
      sev.toUpperCase() + ' '));
    li.appendChild(el('span', null,
      sigName(audit, issue.sigId) + (issue.event ? ' — ' + issue.event : '') + ': '));
    li.appendChild(el('span', null, issue.message || issue.code || ''));
    var entry = null;
    if (Q && issue.code && Q.FIX_LIBRARY) {
      try { entry = Q.FIX_LIBRARY[issue.code]; } catch (e) { entry = null; }
    }
    if (entry && Array.isArray(entry.steps) && entry.steps.length > 0) {
      var wrap = el('div', 'fix-wrap');
      wrap.appendChild(el('span', 'fix-title',
        'What to do' + (entry.title ? ' — ' + entry.title : '')));
      var steps = el('ul', 'fix-steps');
      entry.steps.forEach(function (s) { steps.appendChild(el('li', null, String(s))); });
      steps.appendChild(el('li', null,
        'Or have SyncOps Studio fix it for you → https://syncopsstudio.web.app/services'));
      wrap.appendChild(steps);
      li.appendChild(wrap);
    }
    list.appendChild(li);
  });
}

function consentLabel(v) {
  if (v === true || v === 'granted') return 'granted';
  if (v === false || v === 'denied') return 'denied';
  if (v === 'not required') return 'not required';
  return 'not seen';
}

function renderConsent(audit, consent) {
  var body = $('consentBody');
  body.textContent = '';
  var notes = $('consentNotes');
  notes.textContent = '';
  if (!consent || !consent.present) {
    var tr = el('tr');
    tr.appendChild(el('td', null, 'Consent Mode'));
    tr.appendChild(el('td', null, 'no consent signals seen on this page'));
    body.appendChild(tr);
  } else {
    CONSENT_KEYS.forEach(function (key) {
      var tr = el('tr');
      tr.appendChild(el('td', null, key));
      tr.appendChild(el('td', null, consentLabel(consent.states ? consent.states[key] : undefined)));
      body.appendChild(tr);
    });
  }
  if (consent) {
    (consent.notes || []).forEach(function (n) { notes.appendChild(el('p', 'note', n)); });
    (consent.firedWhileDenied || []).forEach(function (sigId) {
      notes.appendChild(el('p', 'note',
        sigName(audit, sigId) + ' sent requests while a consent state was denied. ' +
        'That can be a legal cookieless ping — recorded as seen, not judged.'));
    });
    if (consent.raw && (consent.raw.gcs || consent.raw.gcd)) {
      notes.appendChild(el('p', 'note',
        'Raw signals: ' + [consent.raw.gcs ? 'gcs=' + consent.raw.gcs : '',
          consent.raw.gcd ? 'gcd=' + consent.raw.gcd : ''].filter(Boolean).join(' · ')));
    }
  }
}

function renderDedup(audit, dedup) {
  var body = $('dedupBody');
  body.textContent = '';
  if (!dedup || dedup.length === 0) {
    var tr = el('tr');
    var td = el('td', null, 'No event-carrying platforms were observed on this page — nothing to check.');
    td.colSpan = 3;
    tr.appendChild(td);
    body.appendChild(tr);
    return;
  }
  dedup.forEach(function (d) {
    var tr = el('tr');
    tr.appendChild(el('td', null, sigName(audit, d.sigId)));
    tr.appendChild(el('td', null, d.event || ''));
    tr.appendChild(el('td', null, d.hasEventId ? 'seen' : 'not seen'));
    body.appendChild(tr);
  });
}

function renderCantSee(audit, consent, dedup) {
  var line = $('signalLossLine');
  line.hidden = true;
  line.textContent = '';
  if (Q && typeof Q.signalLossRisk === 'function') {
    var risk = qCall(function () { return Q.signalLossRisk(audit, consent, dedup); });
    if (risk && risk.rangeText) {
      line.textContent = String(risk.rangeText);
      line.hidden = false;
    }
  }
  var wrap = $('cantSeeList');
  wrap.textContent = '';
  var items = Q ? (qCall(function () { return Q.cantSeeChecklist(); }) || []) : [];
  if (items.length === 0) {
    (audit.limitations || []).forEach(function (line) {
      var div = el('div', 'cantsee-item');
      div.appendChild(el('span', 'why', line));
      wrap.appendChild(div);
    });
    return;
  }
  items.forEach(function (item) {
    var div = el('div', 'cantsee-item');
    div.appendChild(el('div', 'item', item.item));
    if (item.why) div.appendChild(el('div', 'why', item.why));
    if (item.service) {
      div.appendChild(el('div', 'service', 'Checked properly in the Deep Test — ' + item.service + '.'));
    }
    wrap.appendChild(div);
  });
}

function render(payload) {
  var audit = payload && payload.audit;
  if (!audit || audit.error) {
    $('emptyState').hidden = false;
    $('reportBody').hidden = true;
    return;
  }
  $('emptyState').hidden = true;
  $('reportBody').hidden = false;

  var issues = payload.issues || [];
  var score = payload.score ||
    (Q ? qCall(function () { return Q.healthScore(audit, issues); }) : null);
  var consent = payload.consent ||
    (Q ? qCall(function () { return Q.decodeConsent(audit); }) : null);
  var dedup = payload.dedup ||
    (Q ? qCall(function () { return Q.dedupReadiness(audit); }) || [] : []);

  renderMeta(audit);
  renderScore(score);
  renderTags(audit);
  renderBlocked(audit);
  renderEvents(audit);
  renderPayload(audit, issues);
  renderConsent(audit, consent);
  renderDedup(audit, dedup);
  renderCantSee(audit, consent, dedup);
}

/* ---------- init ---------- */

document.addEventListener('DOMContentLoaded', function () {
  $('printBtn').addEventListener('click', function () { window.print(); });
  wireBranding();

  var historyIdx = null;
  try {
    var raw = new URLSearchParams(window.location.search).get('history');
    if (raw !== null && raw !== '') {
      var n = parseInt(raw, 10);
      if (!isNaN(n) && n >= 0) historyIdx = n;
    }
  } catch (e) { /* no query string — current-audit mode */ }

  storageGet(['pa_branding', 'pa_report_payload', 'pa_history'], function (items) {
    applyBranding(items.pa_branding || {});
    var payload = null;
    if (historyIdx !== null && Array.isArray(items.pa_history) && items.pa_history[historyIdx]) {
      var entry = items.pa_history[historyIdx];
      payload = {
        audit: entry.audit,
        issues: entry.issues || [],
        score: entry.score || null,
        consent: null, /* recomputed from the stored audit by the quality engine */
        dedup: null
      };
    } else if (items.pa_report_payload) {
      payload = items.pa_report_payload;
    }
    render(payload);
  });
});
