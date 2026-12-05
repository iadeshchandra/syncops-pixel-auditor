/*
 * Pixel Lens by SyncOps — side panel logic (v3).
 *
 * The panel is the full workspace: same audit as the popup (inject
 * signatures.js + stack-data.js + detector.js into the active tab's MAIN
 * world via activeTab + scripting, then read the plain-JSON result the
 * detector left on window.__SYNCOPS_AUDIT_RESULT__), rendered wider —
 * tracking health up top, the tech-stack profile (SyncOpsStack matcher
 * over the detector's stackCtx) beneath it, then the quality sections.
 *
 * Everything is local: no network calls, nothing leaves the browser.
 * Page-supplied strings (IDs, hostnames, URLs, evidence) render with
 * textContent only.
 *
 * The profiler pieces (stack-data.js / stack-matcher.js at the extension
 * root, and result.stackCtx from the detector) are guarded throughout:
 * if any is absent the panel still audits and says so honestly.
 */
'use strict';

var SERVICES_URL = 'https://syncopsstudio.web.app/services';
var CORE_IDS = ['meta', 'google', 'tiktok', 'pinterest', 'snapchat', 'reddit', 'bing'];
var CATEGORY_ORDER = ['Ad platform', 'Analytics', 'Tag manager', 'Experience & CRM', 'Consent', 'Chat'];
var CONSENT_KEYS = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
var LAST_AUDIT_KEY = 'pa_last_audit';

var Q = (typeof window !== 'undefined' && window.SyncOpsQuality) || null;
var panelResult = null;
var stackMatcher = null; /* built lazily, once — the index is the expensive part */

function $(id) { return document.getElementById(id); }

function el(tag, className, text) {
  var node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function isAuditableUrl(url) {
  return typeof url === 'string' &&
    (url.indexOf('http://') === 0 || url.indexOf('https://') === 0 || url.indexOf('file://') === 0);
}

function setStatus(text, isError) {
  var s = $('panelStatus');
  s.textContent = text || '';
  s.className = 'status' + (isError ? ' error' : '');
}

function qCall(fn) {
  try { return fn(); } catch (e) { return null; }
}

/* ----- v3 Wave 2: fix steps + duplicate explainers (guarded) ----- */

var currentDupMap = null; /* sigId -> duplicateExplainers entry, per render */

function fixEntryFor(code) {
  if (!Q || !code || !Q.FIX_LIBRARY) return null;
  var entry = null;
  try { entry = Q.FIX_LIBRARY[code]; } catch (e) { entry = null; }
  return entry && Array.isArray(entry.steps) && entry.steps.length > 0 ? entry : null;
}

/* The last line of every expanded fix block: one calm door to the studio.
 * A text link in the muted footer style — no banners, no popups, ever. */
function buildFixCreditLine() {
  var b = el('button', 'link-btn fix-credit', 'Or have SyncOps Studio fix it for you →');
  b.type = 'button';
  b.addEventListener('click', function () { chrome.tabs.create({ url: SERVICES_URL }); });
  return b;
}

function buildFixToggle(code) {
  var entry = fixEntryFor(code);
  if (!entry) return null;
  var wrap = el('div', 'fix-wrap');
  var btn = document.createElement('button');
  btn.className = 'link-btn fix-toggle';
  btn.type = 'button';
  btn.textContent = 'How to fix';
  btn.setAttribute('aria-expanded', 'false');
  var box = el('div', 'fix-steps');
  box.hidden = true;
  if (entry.title) box.appendChild(el('div', 'fix-title', entry.title));
  var list = el('ol', 'fix-list');
  entry.steps.forEach(function (s) { list.appendChild(el('li', null, String(s))); });
  box.appendChild(list);
  box.appendChild(buildFixCreditLine());
  btn.addEventListener('click', function () {
    var open = box.hidden;
    box.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Hide fix steps' : 'How to fix';
  });
  wrap.appendChild(btn);
  wrap.appendChild(box);
  return wrap;
}

function isDuplicateWarning(text) {
  return /installed twice|multiple pixels|duplicate/i.test(String(text || ''));
}

function computeDupMap(result) {
  currentDupMap = null;
  if (!Q || typeof Q.duplicateExplainers !== 'function') return;
  var entries = qCall(function () { return Q.duplicateExplainers(result); });
  if (!Array.isArray(entries)) return;
  var map = {};
  entries.forEach(function (e) {
    if (e && e.sigId && Array.isArray(e.likely)) map[e.sigId] = e;
  });
  currentDupMap = map;
}

function appendWarningExtras(row, sigId, warningText) {
  if (!isDuplicateWarning(warningText)) return;
  var toggle = buildFixToggle('DUPLICATE');
  if (toggle) row.appendChild(toggle);
  var entry = currentDupMap && sigId ? currentDupMap[sigId] : null;
  if (entry) {
    entry.likely.forEach(function (s) {
      row.appendChild(el('div', 'dup-likely', 'Likely: ' + s));
    });
  }
}

/* ----- v3.1: present but not running (blocked / held tags) -----
 * The script sits on the page but the tag never ran — likely blocked by an
 * ad blocker or held by consent, or it failed to load. These tags are NOT
 * found and are never counted as found: they get their own amber group.
 * Fully guarded — engine absent or empty → nothing changes. */
function computeBlocked(result) {
  var empty = { list: [], byId: {} };
  if (!Q || typeof Q.blockedTags !== 'function') return empty;
  var entries = qCall(function () { return Q.blockedTags(result); });
  if (!Array.isArray(entries)) return empty;
  var byId = {};
  var list = [];
  entries.forEach(function (e) {
    if (!e || !e.sigId) return;
    byId[e.sigId] = e;
    list.push(e);
  });
  return { list: list, byId: byId };
}

function renderBlocked(result, blockedInfo) {
  var section = $('panelBlockedSection');
  var list = $('panelBlockedList');
  if (!section || !list) return;
  list.textContent = '';
  var entries = blockedInfo ? blockedInfo.list : [];
  section.hidden = entries.length === 0;
  entries.forEach(function (e) {
    var row = el('div', 'row blocked');
    var head = el('div', 'row-head');
    head.appendChild(el('span', 'dot off'));
    head.appendChild(el('span', 'row-name', sigName(result, e.sigId)));
    row.appendChild(head);
    if (e.reason) row.appendChild(el('div', 'blocked-reason', String(e.reason)));
    (Array.isArray(e.evidence) ? e.evidence : []).forEach(function (ev) {
      row.appendChild(el('div', 'blocked-evidence', String(ev)));
    });
    list.appendChild(row);
  });
}

function evidenceText(x) {
  if (x === null || x === undefined) return '';
  if (typeof x === 'string') return x;
  if (typeof x === 'object') return String(x.host || x.url || x.domain || x.value || x.name || '');
  return String(x);
}

function sigName(audit, sigId) {
  var all = ((audit && audit.tags) || []).concat((audit && audit.channels) || []);
  for (var i = 0; i < all.length; i++) {
    if ((all[i].id || all[i].key) === sigId) return all[i].name || sigId;
  }
  return sigId;
}

function signalChips(signals) {
  var wrap = el('span', 'sig-chips');
  [['global', 'global'], ['script', 'script'], ['network', 'network']].forEach(function (pair) {
    var chip = el('span', 'sig-chip' + (signals && signals[pair[0]] ? ' hit' : ''), pair[1]);
    chip.title = signals && signals[pair[0]]
      ? 'Proved by the ' + pair[1] + ' signal'
      : 'No ' + pair[1] + ' signal seen';
    wrap.appendChild(chip);
  });
  return wrap;
}

/* ---------- v3 Wave 3: validator deep links ----------
 * Official platform manager roots. The link opens the platform's OWN
 * tool in a new tab — we send nothing to it and pass no page data. */
var VALIDATOR_LINKS = {
  meta: { label: 'Meta Events Manager — Test Events', url: 'https://www.facebook.com/events_manager2' },
  google: { label: 'GA4 — Realtime / DebugView', url: 'https://analytics.google.com/' },
  google_ads: { label: 'GA4 — Realtime / DebugView', url: 'https://analytics.google.com/' },
  ga4: { label: 'GA4 — Realtime / DebugView', url: 'https://analytics.google.com/' },
  tiktok: { label: 'TikTok Events Manager — Test Events', url: 'https://ads.tiktok.com/' },
  pinterest: { label: 'Pinterest Ads Manager — Conversions', url: 'https://ads.pinterest.com/' },
  snapchat: { label: 'Snapchat Events Manager', url: 'https://ads.snapchat.com/' },
  reddit: { label: 'Reddit Ads — Events', url: 'https://ads.reddit.com/' },
  bing: { label: 'Microsoft Ads — UET Tag Helper', url: 'https://ads.microsoft.com/' },
  linkedin: { label: 'LinkedIn Campaign Manager — Insight Tag', url: 'https://www.linkedin.com/campaignmanager' }
};

function validatorLinkFor(sigId) {
  var v = sigId ? VALIDATOR_LINKS[sigId] : null;
  if (!v) return null;
  var b = el('button', 'validator-link', 'Test in the official tool ↗');
  b.type = 'button';
  b.title = v.label + ' — opens the platform\'s own tool in a new tab. We don\'t send anything to it.';
  b.addEventListener('click', function () { chrome.tabs.create({ url: v.url }); });
  return b;
}

/* ---------- v3 Wave 3: dark mode (pa_theme, default light) ---------- */

var THEME_KEY = 'pa_theme';

function applyTheme(theme) {
  var t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  var btn = $('themeToggle');
  if (btn) {
    btn.textContent = t === 'dark' ? '☀' : '☾';
    btn.title = t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  }
}

function initTheme() {
  applyTheme('light');
  if (!chrome.storage || !chrome.storage.local) return;
  chrome.storage.local.get([THEME_KEY], function (items) {
    void chrome.runtime.lastError;
    applyTheme(items && items[THEME_KEY] === 'dark' ? 'dark' : 'light');
  });
}

function toggleTheme() {
  var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  if (!chrome.storage || !chrome.storage.local) return;
  var obj = {};
  obj[THEME_KEY] = next;
  chrome.storage.local.set(obj, function () { void chrome.runtime.lastError; });
}

/* ---------- v3 Wave 3: re-check reminders (pa_reminders) ----------
 * A reminder is only ever READ when the panel/popup opens — nothing
 * runs in the background, no alarms, no notifications. It is a
 * reminder, never monitoring. */

var REMINDERS_KEY = 'pa_reminders';

function loadReminders(cb) {
  if (!chrome.storage || !chrome.storage.local) { cb([]); return; }
  chrome.storage.local.get([REMINDERS_KEY], function (items) {
    void chrome.runtime.lastError;
    cb(items && Array.isArray(items[REMINDERS_KEY]) ? items[REMINDERS_KEY] : []);
  });
}

function saveReminders(list, cb) {
  if (!chrome.storage || !chrome.storage.local) { if (cb) cb(); return; }
  var obj = {};
  obj[REMINDERS_KEY] = list;
  chrome.storage.local.set(obj, function () {
    void chrome.runtime.lastError;
    if (cb) cb();
  });
}

function setReminder(host, days, done) {
  if (!host) { if (done) done(); return; }
  loadReminders(function (list) {
    var kept = list.filter(function (r) { return r && r.host !== host; });
    kept.push({ host: host, due: Date.now() + days * 86400000 });
    saveReminders(kept, done);
  });
}

function renderReminderBanner() {
  var wrap = $('panelReminderBanner');
  if (!wrap) return;
  loadReminders(function (list) {
    wrap.textContent = '';
    var now = Date.now();
    var due = list.filter(function (r) {
      return r && r.host && typeof r.due === 'number' && r.due <= now;
    });
    wrap.hidden = due.length === 0;
    due.forEach(function (r) {
      var row = el('div', 'reminder-row');
      row.appendChild(el('span', null, 'Re-audit due: ' + r.host));
      var dismiss = el('button', 'reminder-dismiss', 'Dismiss');
      dismiss.type = 'button';
      dismiss.addEventListener('click', function () {
        loadReminders(function (fresh) {
          saveReminders(fresh.filter(function (x) {
            return !(x && x.host === r.host && x.due === r.due);
          }), renderReminderBanner);
        });
      });
      row.appendChild(dismiss);
      wrap.appendChild(row);
    });
  });
}

function buildRemindControls(host) {
  var wrap = el('div', 'remind-actions');
  wrap.appendChild(el('span', 'remind-label', 'Re-check reminder:'));
  [7, 30].forEach(function (days) {
    var b = el('button', 'remind-btn', 'Remind in ' + days + ' days');
    b.type = 'button';
    b.addEventListener('click', function () {
      setReminder(host, days, function () {
        b.textContent = 'Reminder set ✓';
        setTimeout(function () { b.textContent = 'Remind in ' + days + ' days'; }, 1800);
      });
    });
    wrap.appendChild(b);
  });
  return wrap;
}

/* ---------- v3 Wave 3: history list + import/export (pa_history) ---------- */

/* v3.1.1: history persists and exports STRIPPED copies of audits —
 * event names, platforms, parameter keys and shapes, never parameter
 * values (a value can be a customer's email or an order total). Applied
 * on export (older entries saved before v3.1.1 may still hold values)
 * and on import (an export file from an older version is stripped
 * before it is stored). If the quality engine is somehow unavailable,
 * fall back to dropping the parameter carriers entirely rather than
 * storing raw values. (Identical helper in popup.js.) */
function storedAuditCopy(result) {
  if (Q && typeof Q.stripParamsForStore === 'function') {
    var stripped = qCall(function () { return Q.stripParamsForStore(result); });
    if (stripped) return stripped;
  }
  var copy = {};
  Object.keys(result || {}).forEach(function (k) { copy[k] = result[k]; });
  copy.eventParams = [];
  copy.gaRequests = [];
  return copy;
}

function strippedEntry(entry) {
  if (!entry || typeof entry !== 'object' || !entry.audit) return entry;
  var out = {};
  Object.keys(entry).forEach(function (k) { out[k] = entry[k]; });
  out.audit = storedAuditCopy(entry.audit);
  return out;
}

var HISTORY_KEY = 'pa_history';
var HISTORY_CAP = 50;

function loadHistory(cb) {
  if (!chrome.storage || !chrome.storage.local) { cb([]); return; }
  chrome.storage.local.get([HISTORY_KEY], function (items) {
    void chrome.runtime.lastError;
    cb(items && Array.isArray(items[HISTORY_KEY]) ? items[HISTORY_KEY] : []);
  });
}

function renderPanelHistory() {
  var list = $('panelHistoryList');
  if (!list) return;
  loadHistory(function (entries) {
    list.textContent = '';
    if (entries.length === 0) {
      list.appendChild(el('p', 'history-empty',
        'No saved audits yet — save one from the popup and it will appear here.'));
      return;
    }
    var lastHost = null;
    for (var i = entries.length - 1; i >= 0; i--) {
      (function (entry) {
        if (entry.host !== lastHost) {
          lastHost = entry.host;
          list.appendChild(el('p', 'history-host', entry.host || 'unknown host'));
          if (entry.host) list.appendChild(buildRemindControls(entry.host));
        }
        var row = el('div', 'history-row');
        row.appendChild(el('span', 'history-date', new Date(entry.ts).toLocaleString()));
        row.appendChild(el('span', 'history-score',
          entry.score && typeof entry.score.score === 'number'
            ? entry.score.score + ' / 100' : '—'));
        if (entry.audit) {
          var view = el('button', 'history-view', 'View');
          view.type = 'button';
          view.addEventListener('click', function () { render(entry.audit); });
          row.appendChild(view);
        }
        list.appendChild(row);
      })(entries[i]);
    }
  });
}

function exportHistory() {
  /* Monetization scaffold guard (features.js) — never triggers while
   * enforcement is off; see MONETIZATION-SYSTEM-DESIGN-2026-12-05.md. */
  if (typeof window !== 'undefined' && window.SyncOpsFeatures && !window.SyncOpsFeatures.has('history_export_import')) return;
  loadHistory(function (entries) {
    var blob = new Blob([JSON.stringify(entries.map(strippedEntry), null, 2)],
      { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'pixel-lens-history-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  });
}

function importHistory(file) {
  var out = $('panelHistoryImportResult');
  function show(msg) {
    if (!out) return;
    out.hidden = false;
    out.textContent = msg;
  }
  if (!file) return;
  if (!chrome.storage || !chrome.storage.local) {
    show('Import unavailable — local storage is not accessible in this browser.');
    return;
  }
  var reader = new FileReader();
  reader.onload = function () {
    var parsed = null;
    try { parsed = JSON.parse(String(reader.result || '')); } catch (e) { parsed = null; }
    if (!Array.isArray(parsed)) {
      show('Import failed — that file is not a history export (expected a JSON list of saved audits). Nothing was changed.');
      return;
    }
    var valid = parsed.filter(function (e) {
      return e && typeof e === 'object' &&
        typeof e.ts === 'string' && typeof e.url === 'string' &&
        e.audit && typeof e.audit === 'object';
    }).map(strippedEntry);
    if (valid.length === 0) {
      show('Import failed — no recognisable saved audits in that file. Nothing was changed.');
      return;
    }
    loadHistory(function (existing) {
      var merged = existing.concat(valid);
      merged.sort(function (a, b) {
        return String(a.ts) < String(b.ts) ? -1 : String(a.ts) > String(b.ts) ? 1 : 0;
      });
      while (merged.length > HISTORY_CAP) merged.shift();
      var obj = {};
      obj[HISTORY_KEY] = merged;
      chrome.storage.local.set(obj, function () {
        void chrome.runtime.lastError;
        show('Imported ' + valid.length + (valid.length === 1 ? ' audit' : ' audits') +
          ' — history now holds ' + merged.length + ' saved audits.');
        renderPanelHistory();
      });
    });
  };
  reader.onerror = function () {
    show('Import failed — the file could not be read. Nothing was changed.');
  };
  reader.readAsText(file);
}

/* ---------- the audit (mirrors the popup's injection sequence) ---------- */

function runPanelAudit() {
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    var tab = tabs && tabs[0] ? tabs[0] : null;
    if (!tab || !tab.id) {
      setStatus('No active tab to audit.', true);
      return;
    }
    if (!isAuditableUrl(tab.url)) {
      setStatus('This page can\'t be audited — browser pages (chrome://), the Web Store ' +
        'and new-tab pages don\'t expose their pixels. Open a normal website and try again.', true);
      return;
    }
    var btn = $('panelAuditBtn');
    btn.disabled = true;
    setStatus('Auditing…');

    chrome.scripting.executeScript(
      {
        target: { tabId: tab.id }, world: 'MAIN',
        files: ['signatures.js', 'stack-data.js', 'detector.js']
      },
      function () {
        if (chrome.runtime.lastError) {
          btn.disabled = false;
          setStatus('Couldn\'t audit this page: ' + chrome.runtime.lastError.message, true);
          return;
        }
        chrome.scripting.executeScript(
          {
            target: { tabId: tab.id }, world: 'MAIN',
            func: function () { return window.__SYNCOPS_AUDIT_RESULT__ || null; }
          },
          function (results) {
            btn.disabled = false;
            if (chrome.runtime.lastError || !results || !results[0] || !results[0].result) {
              setStatus('The audit didn\'t return a result on this page.', true);
              return;
            }
            var result = results[0].result;
            if (result.error) {
              setStatus('The audit hit a problem on this page: ' + result.error, true);
              return;
            }
            setStatus('');
            render(result);
            saveLastAudit(result);
          }
        );
      }
    );
  });
}

function saveLastAudit(result) {
  if (!chrome.storage || !chrome.storage.local) return;
  var obj = {};
  obj[LAST_AUDIT_KEY] = storedAuditCopy(result);
  chrome.storage.local.set(obj, function () {
    void chrome.runtime.lastError;
    $('panelLastBtn').hidden = false;
  });
}

function showLastAudit() {
  if (!chrome.storage || !chrome.storage.local) return;
  chrome.storage.local.get([LAST_AUDIT_KEY], function (items) {
    void chrome.runtime.lastError;
    var saved = items && items[LAST_AUDIT_KEY];
    if (!saved) {
      setStatus('No saved audit found in this browser yet.', true);
      $('panelLastBtn').hidden = true;
      return;
    }
    setStatus('Showing the last audit saved in this browser — run a fresh audit for the tab you are on now.');
    render(saved);
  });
}

/* ---------- summary + tracking ---------- */

function computeQuality(result) {
  if (!Q) return null;
  var issues = qCall(function () { return Q.validatePayloads(result); }) || [];
  var consent = qCall(function () { return Q.decodeConsent(result); });
  var dedup = qCall(function () { return Q.dedupReadiness(result); }) || [];
  var score = qCall(function () { return Q.healthScore(result, issues); });
  return { issues: issues, consent: consent, dedup: dedup, score: score };
}

function renderSummary(result, bundle, isSandbox) {
  var card = $('panelSummary');
  card.textContent = '';
  card.appendChild(el('div', 'summary-host', result.host || result.url || 'unknown host'));
  if (result.url) card.appendChild(el('div', 'summary-url', result.url));

  var meta = el('div', 'summary-meta');
  if (result.auditedAt) {
    meta.appendChild(el('span', null, 'Audited ' + new Date(result.auditedAt).toLocaleString()));
  }
  var blockedInfoS = computeBlocked(result);
  var blockedCoreS = (result.channels || []).filter(function (c) {
    return blockedInfoS.byId[c.id || c.key];
  }).length;
  if (isSandbox) {
    /* Same honesty rule as the popup: a checkout sandbox page must
     * never print "0 of 7 core channels found" as if it were a
     * finding — no browser audit can see Web Pixels pixels. */
    meta.appendChild(el('span', null,
      'Shopify checkout sandbox — ad pixels run in a Web Pixels iframe this audit cannot see, so channel counts are not meaningful.'));
  } else {
    if (result.coverage) {
      meta.appendChild(el('span', null,
        (result.coverage.found - blockedCoreS) + ' of ' + result.coverage.total + ' core channels found'));
    }
    if (result.tagCoverage) {
      meta.appendChild(el('span', null,
        (result.tagCoverage.found - blockedInfoS.count) + ' of ' + result.tagCoverage.total + ' known tags overall'));
    }
  }
  if (blockedInfoS.count > 0) {
    meta.appendChild(el('span', null,
      blockedInfoS.count + ' present but not running'));
  }
  card.appendChild(meta);

  if (bundle && bundle.score) {
    var s = bundle.score;
    var wrap = el('div', 'summary-score');
    var num = el('span', 'score-num' + (s.score >= 80 ? '' : s.score >= 50 ? ' mid' : ' low'),
      String(s.score));
    wrap.appendChild(num);
    wrap.appendChild(el('span', 'score-grade', (s.grade || '') + ' — tracking health'));
    card.appendChild(wrap);
    var bd = el('div', 'score-breakdown');
    (s.breakdown || []).forEach(function (line) {
      var row = el('div', 'score-line');
      row.appendChild(el('span', null, line.label + (line.note ? ' — ' + line.note : '')));
      row.appendChild(el('span', 'pts', line.points + ' / ' + line.max));
      bd.appendChild(row);
    });
    card.appendChild(bd);
  }
}

function renderChannelRow(channel, found, blockedEntry) {
  var row = el('div', 'row' + (found ? '' : ' missing'));
  var head = el('div', 'row-head');
  head.appendChild(el('span', 'dot ' + (found ? 'on' : 'off')));
  head.appendChild(el('span', 'row-name', channel.name));
  head.appendChild(el('span', 'row-ident', channel.identifier));
  if (found && channel.signals) head.appendChild(signalChips(channel.signals));
  row.appendChild(head);
  if (!found && blockedEntry) {
    row.appendChild(el('div', 'blocked-state', 'on page — not running'));
  }

  if (found) {
    (channel.groups || []).forEach(function (group) {
      if (!group.ids || group.ids.length === 0) return;
      var line = el('div', 'row-ids');
      line.appendChild(el('span', 'id-label', group.label + ': '));
      line.appendChild(document.createTextNode(group.ids.join(', ')));
      row.appendChild(line);
    });
    if (channel.events && channel.events.length > 0) {
      var ev = el('div', 'row-events');
      ev.appendChild(document.createTextNode('Events seen on this page: '));
      ev.appendChild(el('span', 'ev', channel.events.join(', ')));
      row.appendChild(ev);
    }
    (channel.warnings || []).forEach(function (w) {
      row.appendChild(el('div', 'row-warning', '⚠ ' + w));
      appendWarningExtras(row, channel.id || channel.key, w);
    });
    var vl = validatorLinkFor(channel.id || channel.key);
    if (vl) row.appendChild(vl);
  }
  return row;
}

function renderExtraTags(result) {
  var blocked = computeBlocked(result);
  var extras = (result.tags || []).filter(function (t) {
    return t.found && CORE_IDS.indexOf(t.id) < 0 && !blocked.byId[t.id];
  });
  var section = $('panelExtraSection');
  var groups = $('panelExtraTags');
  groups.textContent = '';
  section.hidden = extras.length === 0;
  if (extras.length === 0) return;

  CATEGORY_ORDER.forEach(function (cat) {
    var inCat = extras.filter(function (t) { return t.category === cat; });
    if (inCat.length === 0) return;
    groups.appendChild(el('p', 'tag-cat', cat));
    inCat.forEach(function (t) {
      var row = el('div', 'tag-row');
      var head = el('div', 'row-head');
      head.appendChild(el('span', 'dot on'));
      head.appendChild(el('span', 'row-name', t.name));
      head.appendChild(el('span', 'row-ident', t.identifier));
      head.appendChild(signalChips(t.signals));
      row.appendChild(head);
      if (t.ids && t.ids.length > 0) {
        row.appendChild(el('div', 'tag-detail', t.ids.join(', ')));
      }
      if (t.events && t.events.length > 0) {
        row.appendChild(el('div', 'tag-detail events', 'Events seen: ' + t.events.join(', ')));
      }
      (t.warnings || []).forEach(function (w) {
        row.appendChild(el('div', 'row-warning', '⚠ ' + w));
        appendWarningExtras(row, t.id, w);
      });
      var vl = validatorLinkFor(t.id);
      if (vl) row.appendChild(vl);
      groups.appendChild(row);
    });
  });
}

/* ---------- tech stack (SyncOpsStack over result.stackCtx) ---------- */

function getStackMatcher() {
  if (stackMatcher) return stackMatcher;
  if (typeof SyncOpsStack === 'undefined' || typeof SyncOpsStackData === 'undefined') return null;
  if (!SyncOpsStackData || !Array.isArray(SyncOpsStackData.STACK)) return null;
  try {
    if (typeof SyncOpsStack.createMatcher === 'function') {
      stackMatcher = SyncOpsStack.createMatcher(SyncOpsStackData.STACK);
    } else if (typeof SyncOpsStack.buildIndex === 'function' &&
               typeof SyncOpsStack.match === 'function') {
      var index = SyncOpsStack.buildIndex(SyncOpsStackData.STACK);
      stackMatcher = {
        match: function (ctx) { return SyncOpsStack.match(ctx, index); }
      };
    }
  } catch (e) {
    return null;
  }
  return stackMatcher;
}

/* Runs the stack matcher once; renderStack renders the detections and
 * renderShopify reuses them. Returns null when profiling is impossible
 * (no stackCtx or no matcher), [] when it ran and matched nothing. */
function getStackDetections(result) {
  if (!result.stackCtx) return null;
  var matcher = getStackMatcher();
  if (!matcher) return null;
  return qCall(function () { return matcher.match(result.stackCtx); }) || [];
}

function renderStack(result, detections) {
  var meta = $('panelStackMeta');
  var wrap = $('panelStack');
  meta.textContent = '';
  wrap.textContent = '';

  var datasetReady = typeof SyncOpsStackData !== 'undefined' && SyncOpsStackData &&
    Array.isArray(SyncOpsStackData.STACK);
  if (datasetReady) {
    meta.appendChild(document.createTextNode('Stack signatures: ' +
      SyncOpsStackData.STACK.length + ' · dataset ' +
      (SyncOpsStackData.STACK_VERSION || 'unknown')));
  }

  if (!result.stackCtx) {
    wrap.appendChild(el('p', 'stack-empty',
      'Stack data unavailable on this page — the profiler could not collect this page\'s technology signals.'));
    return;
  }
  if (!detections) {
    wrap.appendChild(el('p', 'stack-empty',
      'Stack profiler unavailable in this build — the fingerprint dataset or matcher did not load.'));
    return;
  }

  if (detections.length > 0) {
    var countLine = el('span', 'stack-count',
      detections.length + (detections.length === 1 ? ' technology' : ' technologies') + ' detected');
    meta.appendChild(document.createTextNode(' · '));
    meta.appendChild(countLine);
  } else {
    wrap.appendChild(el('p', 'stack-empty',
      'No technologies in the current dataset matched this page\'s signals.'));
    return;
  }

  /* group by category, in first-appearance order (detections arrive
     sorted by confidence, strongest first) */
  var order = [];
  var byCat = {};
  detections.forEach(function (d) {
    var cat = d.category || 'Other';
    if (!byCat[cat]) { byCat[cat] = []; order.push(cat); }
    byCat[cat].push(d);
  });

  order.forEach(function (cat) {
    wrap.appendChild(el('h3', 'stack-cat', cat));
    var table = el('table', 'stack-table');
    byCat[cat].forEach(function (d) {
      var tr = document.createElement('tr');
      var nameCell = document.createElement('td');
      nameCell.appendChild(el('span', 'stack-name', d.name || d.id || 'unknown'));
      if (d.version) {
        nameCell.appendChild(document.createTextNode(' '));
        nameCell.appendChild(el('span', 'stack-ver',
          'v' + d.version + ' (best-effort lead)'));
      }
      if (d.evidence && d.evidence.length > 0) {
        nameCell.appendChild(el('span', 'stack-evidence',
          'Proved by: ' + d.evidence.join(' · ')));
      }
      tr.appendChild(nameCell);
      tr.appendChild(el('td', 'stack-conf', 'confidence ' + d.confidence));
      table.appendChild(tr);
    });
    wrap.appendChild(table);
  });
}

/* ---------- quality sections ---------- */

function renderPayload(result, bundle) {
  var list = $('panelPayload');
  list.textContent = '';
  /* Same earned-line rule as the popup: "look complete" only when at
   * least one purchase/checkout event was observed and no issue was
   * raised; zero observed purchases means "nothing to validate yet". */
  var observed = 0;
  if (Q && typeof Q.purchaseEventsObserved === 'function') {
    observed = qCall(function () { return Q.purchaseEventsObserved(result); }) || 0;
  }
  var emptyEl = $('panelPayloadEmpty');
  if (bundle.issues.length > 0) {
    emptyEl.hidden = true;
  } else if (observed > 0) {
    emptyEl.hidden = false;
    emptyEl.textContent = 'Purchase and checkout payloads look complete on this page.';
  } else {
    emptyEl.hidden = false;
    emptyEl.textContent = 'No purchase or checkout event was observed on this page — nothing to validate yet. Audit the thank-you page after a test order.';
  }
  bundle.issues.forEach(function (issue) {
    var sev = String(issue.severity || 'low').toLowerCase();
    if (sev === 'error') sev = 'high';
    if (sev === 'warn') sev = 'medium';
    var row = el('div', 'issue-row sev-' + (sev === 'high' || sev === 'medium' ? sev : 'low'));
    var head = el('div', 'issue-head');
    head.appendChild(el('span', 'issue-sev', sev === 'high' ? '✕' : sev === 'medium' ? '⚠' : 'ℹ'));
    head.appendChild(el('span', 'issue-name', sigName(result, issue.sigId)));
    if (issue.event) head.appendChild(el('span', 'issue-event', issue.event));
    row.appendChild(head);
    row.appendChild(el('div', 'issue-msg', issue.message || issue.code || ''));
    var toggle = buildFixToggle(issue.code);
    if (toggle) row.appendChild(toggle);
    list.appendChild(row);
  });
}

function consentLabel(v) {
  if (v === true || v === 'granted') return ['granted', 'granted'];
  if (v === false || v === 'denied') return ['denied', 'denied'];
  if (v === 'not required') return ['not required', 'unseen'];
  return ['not seen', 'unseen'];
}

function renderConsent(result, bundle) {
  var wrap = $('panelConsent');
  wrap.textContent = '';
  var notes = $('panelConsentNotes');
  notes.textContent = '';
  var c = bundle.consent;
  if (!c || !c.present) {
    var row = el('div', 'state-row');
    row.appendChild(el('span', 'state-name', 'Consent Mode'));
    row.appendChild(el('span', 'state-val unseen', 'no consent signals seen on this page'));
    wrap.appendChild(row);
  } else {
    CONSENT_KEYS.forEach(function (key) {
      var pair = consentLabel(c.states ? c.states[key] : undefined);
      var row = el('div', 'state-row');
      row.appendChild(el('span', 'state-name', key));
      row.appendChild(el('span', 'state-val ' + pair[1], pair[0]));
      wrap.appendChild(row);
    });
  }
  if (c) {
    (c.notes || []).forEach(function (n) { notes.appendChild(el('p', null, n)); });
    (c.firedWhileDenied || []).forEach(function (sigId) {
      notes.appendChild(el('p', null,
        sigName(result, sigId) + ' sent requests while a consent state was denied. ' +
        'That can be a legal cookieless ping — it is recorded here as seen, not judged.'));
    });
    if (c.raw && (c.raw.gcs || c.raw.gcd)) {
      notes.appendChild(el('p', null,
        'Raw signals: ' + [c.raw.gcs ? 'gcs=' + c.raw.gcs : '', c.raw.gcd ? 'gcd=' + c.raw.gcd : '']
          .filter(Boolean).join(' · ')));
    }
  }
}

function renderDedup(result, bundle) {
  var list = $('panelDedup');
  list.textContent = '';
  if (!bundle.dedup || bundle.dedup.length === 0) {
    var row = el('div', 'state-row');
    row.appendChild(el('span', null,
      'No event-carrying platforms were observed on this page — nothing to check.'));
    list.appendChild(row);
    return;
  }
  bundle.dedup.forEach(function (d) {
    var row = el('div', 'state-row');
    row.appendChild(el('span', 'state-name', sigName(result, d.sigId)));
    if (d.event) row.appendChild(el('span', 'issue-event', d.event));
    row.appendChild(el('span', 'state-val ' + (d.hasEventId ? 'granted' : 'denied'),
      d.hasEventId ? 'event_id seen' : 'no event_id seen'));
    list.appendChild(row);
  });
}

/* ---------- v3 Wave 2 sections (after Quality, in render order) ---------- */

function renderSignalLoss(result, bundle) {
  var sec = $('panelSignalLossSection');
  var wrap = $('panelSignalLoss');
  wrap.textContent = '';
  if (!Q || typeof Q.signalLossRisk !== 'function') { sec.hidden = true; return; }
  var r = qCall(function () { return Q.signalLossRisk(result, bundle.consent, bundle.dedup); });
  if (!r) { sec.hidden = true; return; }
  sec.hidden = false;
  var card = el('div', 'signal-card');
  if (r.level) {
    var head = el('div', 'signal-level');
    head.appendChild(document.createTextNode('Overall risk: '));
    head.appendChild(el('span', 'signal-level-val', String(r.level)));
    card.appendChild(head);
  }
  (r.factors || []).forEach(function (f) {
    if (!f) return;
    var row = el('div', 'factor-row');
    row.appendChild(el('span', 'factor-mark ' + (f.present ? 'on' : 'off'),
      f.present ? '✓' : '—'));
    row.appendChild(el('span', null, f.label || ''));
    row.appendChild(el('span', 'factor-state', f.present ? 'present' : 'not seen'));
    card.appendChild(row);
  });
  if (r.rangeText) card.appendChild(el('p', 'signal-range', String(r.rangeText)));
  wrap.appendChild(card);
}

function renderGateway(result) {
  var sec = $('panelGatewaySection');
  var wrap = $('panelGateway');
  wrap.textContent = '';
  if (!Q || typeof Q.tagGateway !== 'function') { sec.hidden = true; return; }
  var g = qCall(function () { return Q.tagGateway(result); });
  if (!g) { sec.hidden = true; return; }
  sec.hidden = false;
  var row = el('div', 'state-row');
  if (g.detected) {
    row.appendChild(el('span', null, 'Google tags are served first-party (Google Tag Gateway)'));
    row.appendChild(el('span', 'state-val granted', 'detected'));
    wrap.appendChild(row);
    (Array.isArray(g.evidence) ? g.evidence : []).forEach(function (x) {
      var text = evidenceText(x);
      if (text) wrap.appendChild(el('div', 'evidence-line', text));
    });
  } else {
    row.appendChild(el('span', null, 'Google tags load from Google domains'));
    row.appendChild(el('span', 'state-val unseen', 'no first-party serving seen'));
    wrap.appendChild(row);
  }
}

function renderShopify(result, detections) {
  var sec = $('panelShopifySection');
  var wrap = $('panelShopify');
  wrap.textContent = '';
  if (!Q || typeof Q.shopifyCheck !== 'function') { sec.hidden = true; return; }
  var s = qCall(function () { return Q.shopifyCheck(result, detections || []); });
  if (!s || !s.isShopify) { sec.hidden = true; return; }
  sec.hidden = false;
  var card = el('div', 'signal-card');
  if (s.checkoutSandbox) {
    /* The Web Pixels explainer replaces the "not found" verdict on
     * this page (the missing list is suppressed in render()). */
    var srow = el('div', 'state-row');
    srow.appendChild(el('span', 'state-name', 'Checkout sandbox'));
    srow.appendChild(el('span', 'state-val unseen', 'pixels not observable here'));
    card.appendChild(srow);
    if (s.sandboxNote) card.appendChild(el('p', 'q-note', String(s.sandboxNote)));
  }
  if (s.checkoutEra) {
    var row = el('div', 'state-row');
    row.appendChild(el('span', 'state-name', 'Checkout era'));
    row.appendChild(el('span', 'state-val granted', String(s.checkoutEra)));
    card.appendChild(row);
  }
  (s.signals || []).forEach(function (x) {
    var text = evidenceText(x);
    if (text) card.appendChild(el('p', 'evidence-line', text));
  });
  if (s.note) card.appendChild(el('p', 'q-note', String(s.note)));
  wrap.appendChild(card);
}

function renderPii(result) {
  var sec = $('panelPiiSection');
  var wrap = $('panelPii');
  wrap.textContent = '';
  if (!Q || typeof Q.piiScan !== 'function') { sec.hidden = true; return; }
  var hits = qCall(function () { return Q.piiScan(result); });
  if (!Array.isArray(hits)) { sec.hidden = true; return; }
  sec.hidden = false;
  if (hits.length === 0) {
    var row = el('div', 'state-row');
    row.appendChild(el('span', null, 'No emails or phone numbers seen in event data'));
    wrap.appendChild(row);
    return;
  }
  hits.forEach(function (h) {
    if (!h) return;
    var row = el('div', 'issue-row sev-medium');
    var head = el('div', 'issue-head');
    head.appendChild(el('span', 'issue-sev', '⚠'));
    head.appendChild(el('span', 'issue-name', sigName(result, h.sigId)));
    if (h.event) head.appendChild(el('span', 'issue-event', h.event));
    row.appendChild(head);
    row.appendChild(el('div', 'issue-msg',
      (h.kind || 'personal data') + ' in field "' + (h.field || '') + '"'));
    wrap.appendChild(row);
  });
}

function renderEnhanced(result) {
  var sec = $('panelEnhancedSection');
  var wrap = $('panelEnhanced');
  wrap.textContent = '';
  if (!Q || typeof Q.enhancedConversions !== 'function') { sec.hidden = true; return; }
  var e = qCall(function () { return Q.enhancedConversions(result); });
  if (!e) { sec.hidden = true; return; }
  sec.hidden = false;
  var row = el('div', 'state-row');
  row.appendChild(el('span', null,
    'Enhanced conversions (hashed user data sent with Google events)'));
  row.appendChild(el('span', 'state-val ' + (e.seen ? 'granted' : 'unseen'),
    e.seen ? 'seen' : 'not seen'));
  wrap.appendChild(row);
  (Array.isArray(e.evidence) ? e.evidence : []).forEach(function (x) {
    var text = evidenceText(x);
    if (text) wrap.appendChild(el('p', 'q-note', text));
  });
}

function renderJsonLd(result) {
  var sec = $('panelJsonLdSection');
  var wrap = $('panelJsonLd');
  wrap.textContent = '';
  if (!Q || typeof Q.jsonLdCheck !== 'function') { sec.hidden = true; return; }
  var j = qCall(function () { return Q.jsonLdCheck(result); });
  if (!j) { sec.hidden = true; return; }
  sec.hidden = false;
  var types = Array.isArray(j.types) ? j.types : [];
  var products = Array.isArray(j.products) ? j.products : [];
  if (types.length === 0 && products.length === 0) {
    var empty = el('div', 'state-row');
    empty.appendChild(el('span', null, 'No structured data (JSON-LD) was found on this page.'));
    wrap.appendChild(empty);
  } else {
    if (types.length > 0) {
      var trow = el('div', 'state-row');
      trow.appendChild(el('span', 'state-name', 'Types found'));
      trow.appendChild(el('span', null, types.join(', ')));
      wrap.appendChild(trow);
    }
    products.forEach(function (p, i) {
      var row = el('div', 'state-row');
      row.appendChild(el('span', 'state-name',
        String((p && (p.name || p.id)) || ('Product ' + (i + 1)))));
      var missing = p && Array.isArray(p.missing) ? p.missing : [];
      if (missing.length === 0) {
        row.appendChild(el('span', 'state-val granted', 'complete'));
      } else {
        row.appendChild(el('span', 'state-val denied', 'missing: ' + missing.join(', ')));
      }
      wrap.appendChild(row);
    });
  }
  if (j.note) wrap.appendChild(el('p', 'q-note', String(j.note)));
}

function renderDataLayer(result) {
  var sec = $('panelDataLayerSection');
  var wrap = $('panelDataLayer');
  wrap.textContent = '';
  if (!Array.isArray(result.dataLayerLog)) { sec.hidden = true; return; }
  sec.hidden = false;
  if (result.dataLayerLog.length === 0) {
    wrap.appendChild(el('p', 'stack-empty',
      'No dataLayer pushes were captured on this page.'));
    return;
  }
  var ol = el('ol', 'dl-timeline');
  result.dataLayerLog.forEach(function (entry) {
    var li = el('li', 'dl-entry');
    var name = entry && entry.event !== undefined && entry.event !== null
      ? String(entry.event) : '(push without an event key)';
    li.appendChild(el('span', 'dl-event', name));
    if (entry && entry.ecommerce) {
      li.appendChild(el('span', 'dl-ecom', 'ecommerce'));
    }
    ol.appendChild(li);
  });
  wrap.appendChild(ol);
}

function renderWave2(result, bundle, detections) {
  renderSignalLoss(result, bundle);
  renderGateway(result);
  renderShopify(result, detections);
  renderPii(result);
  renderEnhanced(result);
  renderJsonLd(result);
  renderDataLayer(result);
}

/* ---------- live events (watcher stream, polled from session storage) ---------- */

var LIVE_EVENTS_KEY = 'pa_live_events';

function relTime(t) {
  var ms = typeof t === 'number' ? t : Date.parse(t);
  if (!ms || isNaN(ms)) return '';
  var s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 2) return 'just now';
  if (s < 60) return s + 's ago';
  var m = Math.floor(s / 60);
  if (m < 60) return m + 'm ago';
  return Math.floor(m / 60) + 'h ago';
}

function renderLiveEvents() {
  var wrap = $('panelLiveEvents');
  if (!wrap) return;
  if (!chrome.storage || !chrome.storage.session) {
    wrap.textContent = '';
    wrap.appendChild(el('p', 'live-empty', 'Live events are unavailable in this browser.'));
    return;
  }
  chrome.storage.session.get([LIVE_EVENTS_KEY], function (items) {
    void chrome.runtime.lastError;
    var events = items && Array.isArray(items[LIVE_EVENTS_KEY])
      ? items[LIVE_EVENTS_KEY] : [];
    wrap.textContent = '';
    if (events.length === 0) {
      wrap.appendChild(el('p', 'live-empty',
        'No live events yet — start watching from the popup, then interact ' +
        'with the page and events will stream in here.'));
      return;
    }
    var list = el('div', 'live-list');
    events.slice().reverse().forEach(function (ev) {
      if (!ev) return;
      var row = el('div', 'live-row');
      row.appendChild(el('span', 'live-source', String(ev.source || 'page')));
      row.appendChild(el('span', 'live-event', String(ev.event || '')));
      row.appendChild(el('span', 'live-time', relTime(ev.t)));
      list.appendChild(row);
    });
    wrap.appendChild(list);
  });
}

function clearLiveEvents() {
  if (!chrome.storage || !chrome.storage.session) return;
  var obj = {};
  obj[LIVE_EVENTS_KEY] = [];
  chrome.storage.session.set(obj, function () {
    void chrome.runtime.lastError;
    renderLiveEvents();
  });
}

/* ---------- render ---------- */

function render(result) {
  panelResult = result;
  computeDupMap(result);
  $('panelResults').hidden = false;
  var bundle = computeQuality(result) ||
    { issues: [], consent: null, dedup: [], score: null };

  var detections = getStackDetections(result);
  var shopifyInfo = null;
  if (Q && typeof Q.shopifyCheck === 'function') {
    shopifyInfo = qCall(function () { return Q.shopifyCheck(result, detections || []); });
  }
  var isSandbox = !!(shopifyInfo && shopifyInfo.checkoutSandbox);

  renderSummary(result, bundle, isSandbox);

  var blockedInfo = computeBlocked(result);

  var foundList = $('panelFoundList');
  var missingList = $('panelMissingList');
  foundList.textContent = '';
  missingList.textContent = '';
  $('panelMissingTitle').hidden = isSandbox;
  missingList.hidden = isSandbox;
  (result.channels || []).forEach(function (channel) {
    var bEntry = blockedInfo.byId[channel.id || channel.key] || null;
    var effFound = channel.found && !bEntry;
    (effFound ? foundList : missingList)
      .appendChild(renderChannelRow(channel, effFound, bEntry));
  });

  var gtm = $('panelGtm');
  gtm.textContent = '';
  gtm.appendChild(el('span', null, 'Infrastructure — Google Tag Manager: '));
  if (result.gtm && result.gtm.containers.length > 0) {
    gtm.appendChild(el('span', 'gtm-id', result.gtm.containers.join(', ')));
  } else {
    gtm.appendChild(document.createTextNode('no container found'));
  }
  gtm.appendChild(document.createTextNode(
    result.gtm && result.gtm.dataLayerPresent ? ' · dataLayer present' : ' · no dataLayer'));

  renderExtraTags(result);

  var unid = $('panelUnidentifiedSection');
  if (result.unidentified && result.unidentified.length > 0) {
    unid.hidden = false;
    $('panelUnidentifiedList').textContent = result.unidentified.join(', ');
  } else {
    unid.hidden = true;
    $('panelUnidentifiedList').textContent = '';
  }

  renderBlocked(result, blockedInfo);

  renderStack(result, detections);
  renderPayload(result, bundle);
  renderConsent(result, bundle);
  renderDedup(result, bundle);
  renderWave2(result, bundle, detections);
}

/* ---------- init ---------- */

function refreshHostLine() {
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    var tab = tabs && tabs[0] ? tabs[0] : null;
    if (tab && tab.url) {
      var host = tab.url;
      try { host = new URL(tab.url).hostname || tab.url; } catch (e) { /* keep raw */ }
      $('panelHostLine').textContent = 'Current tab: ' + host;
    }
  });
}

document.addEventListener('DOMContentLoaded', function () {
  try {
    $('panelVersionText').textContent = 'v' + chrome.runtime.getManifest().version;
  } catch (e) { /* manifest unavailable — leave the placeholder */ }

  initTheme();
  $('themeToggle').addEventListener('click', toggleTheme);
  renderReminderBanner();
  renderPanelHistory();
  $('panelHistoryExportBtn').addEventListener('click', exportHistory);
  $('panelHistoryImportInput').addEventListener('change', function () {
    var input = $('panelHistoryImportInput');
    var file = input.files && input.files[0] ? input.files[0] : null;
    input.value = '';
    if (file) importHistory(file);
  });

  Array.prototype.forEach.call(document.querySelectorAll('.about-link'), function (link) {
    link.addEventListener('click', function () {
      var url = link.getAttribute('data-url');
      if (url) chrome.tabs.create({ url: url });
    });
  });

  $('panelAuditBtn').addEventListener('click', runPanelAudit);
  $('panelLastBtn').addEventListener('click', showLastAudit);
  $('panelLiveClearBtn').addEventListener('click', clearLiveEvents);
  renderLiveEvents();
  setInterval(renderLiveEvents, 1000);

  if (chrome.storage && chrome.storage.local) {
    chrome.storage.local.get([LAST_AUDIT_KEY], function (items) {
      void chrome.runtime.lastError;
      if (items && items[LAST_AUDIT_KEY]) $('panelLastBtn').hidden = false;
    });
  }

  if (chrome.tabs && chrome.tabs.onActivated) {
    chrome.tabs.onActivated.addListener(refreshHostLine);
  }
  refreshHostLine();
});
