/*
 * Pixel Lens by SyncOps — popup logic (v2).
 *
 * Single-page audit: runs ONLY when the user clicks "Audit this page" —
 * chrome.scripting injects signatures.js + detector.js into the active
 * tab's MAIN world (activeTab + scripting, no standing host access), then
 * the popup reads the plain-JSON result the detector left on
 * window.__SYNCOPS_AUDIT_RESULT__.
 *
 * Funnel walk: the user types a domain and clicks "Start funnel walk".
 * Chrome asks for host permission for THAT domain only; the detector is
 * registered as a content script for it (session-scoped), each page load
 * auto-audits into chrome.storage.session, and "Stop & build report"
 * unregisters the scripts, removes the permission, and renders the
 * platforms × events coverage matrix.
 *
 * Everything is local: no network calls, nothing leaves the browser.
 * Page-supplied strings (IDs, hostnames, URLs) render with textContent only.
 */
'use strict';

var DEEP_TEST_URL = 'https://syncopsstudio.web.app/services/deep-test';
var STUDIO_URL = 'https://syncopsstudio.web.app';
var SERVICES_URL = 'https://syncopsstudio.web.app/services';
var EXTENSION_PAGE_URL = 'https://syncopsstudio.web.app/extensions/pixel-lens';
var CORE_IDS = ['meta', 'google', 'tiktok', 'pinterest', 'snapchat', 'reddit', 'bing'];
var CATEGORY_ORDER = ['Ad platform', 'Analytics', 'Tag manager', 'Experience & CRM', 'Consent', 'Chat'];
var WALK_SCRIPT_IDS = ['syncops-walk-detector', 'syncops-walk-bridge'];

var lastResult = null;
var activeTab = null;
var lastWalkText = null;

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
 * A reminder is only ever READ when the popup/panel opens — nothing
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
  var wrap = $('reminderBanner');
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

/* ---------- v3 Wave 3: walk journey templates ----------
 * Templates only guide the expected-steps checklist. A step counts as
 * visited when a walked page's URL loosely matches one of its keywords
 * (substring, case-insensitive); the site root counts as Landing.
 * Matching is deliberately simple and is never presented as proof. */
var WALK_TEMPLATES = {
  ecommerce: {
    name: 'Ecommerce journey',
    steps: [
      { label: 'Landing', keywords: ['home', 'landing'] },
      { label: 'Product', keywords: ['product'] },
      { label: 'Cart', keywords: ['cart', 'basket', 'bag'] },
      { label: 'Checkout', keywords: ['checkout'] },
      { label: 'Thank-you', keywords: ['thank', 'order-confirm', 'confirmation', 'success'] }
    ]
  },
  leadgen: {
    name: 'Lead-gen journey',
    steps: [
      { label: 'Landing', keywords: ['home', 'landing'] },
      { label: 'Form page', keywords: ['form', 'lead', 'quote', 'contact', 'apply', 'signup', 'sign-up', 'register'] },
      { label: 'Thank-you', keywords: ['thank', 'success', 'confirm'] }
    ]
  },
  custom: { name: 'Custom (no labels)', steps: [] }
};
var WALK_TEMPLATE_KEY = 'syncopsWalkTemplate';
var selectedWalkTemplate = 'ecommerce';

function walkStepVisited(step, pages) {
  return (pages || []).some(function (p) {
    var u = String((p && p.url) || '').toLowerCase();
    if (!u) return false;
    var path = u;
    try { path = new URL(u).pathname.toLowerCase(); } catch (e) { /* keep raw */ }
    if (path === '/' || path === '') return step.label === 'Landing';
    return step.keywords.some(function (k) { return u.indexOf(k) >= 0; });
  });
}

function renderWalkSteps(walk) {
  var wrap = $('walkSteps');
  if (!wrap) return;
  var tpl = walk && WALK_TEMPLATES[walk.template] ? WALK_TEMPLATES[walk.template] : null;
  wrap.textContent = '';
  if (!tpl || tpl.steps.length === 0) { wrap.hidden = true; return; }
  wrap.hidden = false;
  wrap.appendChild(el('p', 'walk-steps-title', tpl.name + ' — expected steps'));
  var pages = walk.pages || [];
  tpl.steps.forEach(function (step) {
    var doneStep = walkStepVisited(step, pages);
    var row = el('div', 'walk-step' + (doneStep ? ' done' : ''));
    row.appendChild(el('span', 'walk-step-mark', doneStep ? '✓' : '○'));
    row.appendChild(el('span', null, step.label + (doneStep ? '' : ' — not visited yet')));
    wrap.appendChild(row);
  });
}

function refreshTemplateChips() {
  var chips = document.querySelectorAll('#walkTemplates .template-chip');
  Array.prototype.forEach.call(chips, function (chip) {
    var on = chip.getAttribute('data-template') === selectedWalkTemplate;
    chip.className = 'template-chip' + (on ? ' selected' : '');
    chip.setAttribute('aria-pressed', String(on));
  });
}

function selectWalkTemplate(key, persist) {
  if (!WALK_TEMPLATES[key]) key = 'custom';
  selectedWalkTemplate = key;
  refreshTemplateChips();
  if (persist && chrome.storage && chrome.storage.session) {
    var obj = {};
    obj[WALK_TEMPLATE_KEY] = key;
    chrome.storage.session.set(obj, function () { void chrome.runtime.lastError; });
  }
}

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
  var s = $('status');
  s.textContent = text || '';
  s.className = 'status' + (isError ? ' error' : '');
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

/* ---------- single-page rendering ---------- */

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
  var section = $('tagsSection');
  var groups = $('tagGroups');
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

function render(result) {
  lastResult = result;
  computeDupMap(result);
  $('results').hidden = false;

  var abn = $('adBlockNote');
  if (result.adBlockSuspected === true) {
    abn.hidden = false;
    abn.textContent = 'An ad blocker seems active in this browser — some tags may be ' +
      'blocked and invisible to this audit. For a clean read, re-run in a profile without blockers.';
  } else {
    abn.hidden = true;
    abn.textContent = '';
  }
  $('watchSection').hidden = false;

  var blockedInfo = computeBlocked(result);
  var blockedCoreCount = result.channels.filter(function (c) {
    return blockedInfo.byId[c.id || c.key];
  }).length;

  /* The stack detections feed the Shopify check (profiler match is one
   * of its signals), so they are computed up front; renderStackSummary
   * renders its own section and returns them. */
  var detections = renderStackSummary(result) || [];
  var shopifyInfo = null;
  if (Q && typeof Q.shopifyCheck === 'function') {
    shopifyInfo = qCall(function () { return Q.shopifyCheck(result, detections); });
  }
  var isSandbox = !!(shopifyInfo && shopifyInfo.checkoutSandbox);

  var cov = $('coverage');
  cov.textContent = '';
  if (isSandbox) {
    /* A checkout sandbox page shows "0 of 7 channels found" plus a
     * 100 "Strong" score today — both wrong, because no browser audit
     * can see Web Pixels pixels. The counts are replaced by the honest
     * statement, and the missing list below is suppressed. */
    cov.appendChild(el('span', 'cov-num', 'Shopify checkout sandbox'));
    cov.appendChild(document.createTextNode(
      ' — ad pixels here run in a Web Pixels iframe this audit cannot see, so channel counts are not meaningful.'));
  } else {
    cov.appendChild(el('span', 'cov-num',
      (result.coverage.found - blockedCoreCount) + ' of ' + result.coverage.total));
    cov.appendChild(document.createTextNode(' channels found on this page'));
    if (result.tagCoverage) {
      cov.appendChild(el('span', 'row-ident',
        ' · ' + (result.tagCoverage.found - blockedInfo.count) + ' of ' + result.tagCoverage.total + ' known tags overall'));
    }
    if (blockedInfo.count > 0) {
      cov.appendChild(el('span', 'row-ident',
        ' · ' + blockedInfo.count + ' present but not running'));
    }
  }

  var foundList = $('foundList');
  var missingList = $('missingList');
  foundList.textContent = '';
  missingList.textContent = '';
  $('missingTitle').hidden = isSandbox;
  missingList.hidden = isSandbox;
  result.channels.forEach(function (channel) {
    var bEntry = blockedInfo.byId[channel.id || channel.key] || null;
    var effFound = channel.found && !bEntry;
    (effFound ? foundList : missingList)
      .appendChild(renderChannelRow(channel, effFound, bEntry));
  });
  renderBlocked(result, blockedInfo);

  var gtm = $('gtmRow');
  gtm.textContent = '';
  gtm.appendChild(el('span', null, 'Infrastructure — Google Tag Manager: '));
  if (result.gtm.containers.length > 0) {
    gtm.appendChild(el('span', 'gtm-id', result.gtm.containers.join(', ')));
  } else {
    gtm.appendChild(document.createTextNode('no container found'));
  }
  gtm.appendChild(document.createTextNode(
    result.gtm.dataLayerPresent ? ' · dataLayer present' : ' · no dataLayer'));

  renderExtraTags(result);
  renderShopify(result, shopifyInfo);
  saveLastAudit(result);

  var unid = $('unidentifiedSection');
  if (result.unidentified && result.unidentified.length > 0) {
    unid.hidden = false;
    $('unidentifiedList').textContent = result.unidentified.join(', ');
  } else {
    unid.hidden = true;
    $('unidentifiedList').textContent = '';
  }

  renderQuality(result);
}

/* ---------- plain-text report (Copy audit report) ---------- */

function channelLine(c) {
  var idText = (c.groups || [])
    .filter(function (g) { return g.ids && g.ids.length > 0; })
    .map(function (g) { return g.label + ' ' + g.ids.join(', '); })
    .join(' · ');
  return '- ' + c.name + ' (' + c.identifier + ')' + (idText ? ': ' + idText : '');
}

function buildReport(result) {
  var lines = [];
  lines.push('Pixel Lens by SyncOps — audit report');
  lines.push('Site: ' + (result.host || result.url || 'unknown'));
  lines.push('Page: ' + (result.url || ''));
  lines.push('Date: ' + new Date(result.auditedAt).toUTCString());
  var repBlocked = computeBlocked(result);
  var repBlockedCore = (result.channels || []).filter(function (c) {
    return repBlocked.byId[c.id || c.key];
  }).length;
  var repShopify = (Q && typeof Q.shopifyCheck === 'function')
    ? qCall(function () { return Q.shopifyCheck(result, []); }) : null;
  var repSandbox = !!(repShopify && repShopify.checkoutSandbox);
  lines.push(repSandbox
    ? 'Coverage: Shopify checkout sandbox — ad pixels run in a Web Pixels iframe this audit cannot see, so channel counts are not meaningful here.'
    : 'Coverage: ' + (result.coverage.found - repBlockedCore) + ' of ' + result.coverage.total + ' core channels found' +
    (result.tagCoverage ? ' · ' + (result.tagCoverage.found - repBlocked.count) + ' of ' + result.tagCoverage.total + ' known tags overall' : '') +
    (repBlocked.count > 0 ? ' · ' + repBlocked.count + ' present but not running (script on page, tag never ran — likely blocked/consent-held/failed)' : ''));
  lines.push('');
  lines.push('FOUND');
  result.channels.filter(function (c) { return c.found && !repBlocked.byId[c.id || c.key]; }).forEach(function (c) {
    lines.push(channelLine(c));
    if (c.events && c.events.length > 0) lines.push('  Events seen: ' + c.events.join(', '));
    (c.warnings || []).forEach(function (w) { lines.push('  Warning: ' + w); });
  });
  var blockedCh = result.channels.filter(function (c) { return repBlocked.byId[c.id || c.key]; });
  if (blockedCh.length > 0) {
    lines.push('');
    lines.push('PRESENT BUT NOT RUNNING');
    blockedCh.forEach(function (c) {
      lines.push('- ' + c.name + ' (' + c.identifier + ') — ' +
        (repBlocked.byId[c.id || c.key].reason || 'script on page, tag never ran'));
    });
  }
  if (repSandbox) {
    /* No "NOT FOUND" list on a checkout sandbox page: every channel
     * would list as missing while the pixels may be perfectly installed
     * inside Web Pixels. The explainer replaces the list. */
    lines.push('');
    lines.push('NOT FOUND — NOT APPLICABLE ON THIS PAGE');
    lines.push(repShopify.sandboxNote ||
      'Shopify checkout sandbox — pixels run in a Web Pixels iframe this audit cannot see.');
  } else {
    lines.push('');
    lines.push('NOT FOUND');
    result.channels.filter(function (c) { return !c.found; }).forEach(function (c) {
      lines.push('- ' + c.name + ' (' + c.identifier + ')');
    });
  }

  var extras = (result.tags || []).filter(function (t) {
    return t.found && CORE_IDS.indexOf(t.id) < 0 && !repBlocked.byId[t.id];
  });
  if (extras.length > 0) {
    lines.push('');
    lines.push('ALSO FOUND ON THIS PAGE');
    extras.forEach(function (t) {
      lines.push('- ' + t.name + ' [' + t.category + ']' +
        (t.ids && t.ids.length > 0 ? ': ' + t.ids.join(', ') : ''));
      if (t.events && t.events.length > 0) lines.push('  Events seen: ' + t.events.join(', '));
    });
  }
  if (result.unidentified && result.unidentified.length > 0) {
    lines.push('');
    lines.push('UNIDENTIFIED THIRD-PARTY SCRIPTS (loaded, but not in our signature library)');
    result.unidentified.forEach(function (h) { lines.push('- ' + h); });
  }
  lines.push('');
  lines.push('Google Tag Manager: ' +
    (result.gtm.containers.length > 0 ? result.gtm.containers.join(', ') : 'no container found'));
  lines.push('');
  lines.push('This auditor sees browser-side pixels on this page. The server-side half — ' +
    'Conversions API — cannot be seen from a browser; it is verified inside each ' +
    'platform\'s own test tools.');
  lines.push('SyncOps Studio — ' + STUDIO_URL);
  return lines.join('\n');
}

function copyText(text, btn, doneLabel) {
  var done = function () {
    var original = btn.textContent;
    btn.textContent = doneLabel;
    setTimeout(function () { btn.textContent = original; }, 1800);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
  } else {
    fallbackCopy(text, done);
  }
}

function fallbackCopy(text, done) {
  var ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { /* clipboard unavailable */ }
  document.body.removeChild(ta);
}

/* ---------- the single-page audit ---------- */

/* Injects the detector into the active tab and calls done(result, null)
 * or done(null, errorMessage). Shared by the Audit button and the
 * consent test's Compare step. */
function auditActiveTab(done) {
  chrome.scripting.executeScript(
    { target: { tabId: activeTab.id }, world: 'MAIN', files: ['signatures.js', 'stack-data.js', 'detector.js'] },
    function () {
      if (chrome.runtime.lastError) {
        done(null, 'Couldn\'t audit this page: ' + chrome.runtime.lastError.message);
        return;
      }
      chrome.scripting.executeScript(
        {
          target: { tabId: activeTab.id }, world: 'MAIN',
          func: function () { return window.__SYNCOPS_AUDIT_RESULT__ || null; }
        },
        function (results) {
          if (chrome.runtime.lastError || !results || !results[0] || !results[0].result) {
            done(null, 'The audit didn\'t return a result on this page.');
            return;
          }
          var result = results[0].result;
          if (result.error) {
            done(null, 'The audit hit a problem on this page: ' + result.error);
            return;
          }
          done(result, null);
        }
      );
    }
  );
}

function runAudit() {
  if (!activeTab || !activeTab.id) {
    setStatus('No active tab to audit.', true);
    return;
  }
  if (!isAuditableUrl(activeTab.url)) {
    setStatus('This page can\'t be audited — browser pages (chrome://), the Web Store ' +
      'and new-tab pages don\'t expose their pixels. Open a normal website and try again.', true);
    return;
  }
  var btn = $('auditBtn');
  btn.disabled = true;
  setStatus('Auditing…');
  auditActiveTab(function (result, err) {
    btn.disabled = false;
    if (err) {
      setStatus(err, true);
      return;
    }
    setStatus('');
    render(result);
  });
}

/* ---------- funnel walk ---------- */

function normaliseDomain(raw) {
  if (!raw) return null;
  var s = String(raw).trim().toLowerCase();
  var scheme = 'https';
  if (s.indexOf('http://') === 0) { scheme = 'http'; s = s.slice(7); }
  else if (s.indexOf('https://') === 0) { s = s.slice(8); }
  s = s.split('/')[0].split('?')[0].split('#')[0].trim();
  var host = s, port = '';
  var pm = s.match(/^(.+):(\d+)$/);
  if (pm) { host = pm[1]; port = pm[2]; }
  var hostOk = host === 'localhost' ||
    /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host);
  if (!hostOk) return null;
  var hosts;
  if (host === 'localhost' || host.indexOf('www.') === 0) {
    hosts = host === 'localhost' ? [host] : [host, host.slice(4)];
  } else {
    hosts = [host, 'www.' + host];
  }
  var patterns = hosts.map(function (h) { return scheme + '://' + h + '/*'; });
  return {
    scheme: scheme, host: host, hosts: hosts, patterns: patterns,
    origin: scheme + '://' + host + (port ? ':' + port : '')
  };
}

function showWalkStart() {
  $('walkStart').hidden = false;
  $('walkStatus').hidden = true;
}

function showWalkStatus(walk) {
  $('walkStart').hidden = true;
  $('walkStatus').hidden = false;
  var pages = walk.pages || [];
  $('walkInfo').textContent = 'Recording on ' + walk.host + ' — ' +
    pages.length + (pages.length === 1 ? ' page' : ' pages') + ' captured';
  renderWalkSteps(walk);
  var list = $('walkPages');
  list.textContent = '';
  pages.forEach(function (p) {
    var row = el('div', 'walk-page');
    row.appendChild(document.createTextNode(p.url + ' '));
    row.appendChild(el('span', 'wp-found',
      '— ' + (p.platforms || []).length + ' tags found'));
    list.appendChild(row);
  });
}

function refreshWalkUI() {
  if (!chrome.storage || !chrome.storage.session) return;
  chrome.storage.session.get(['syncopsWalk'], function (items) {
    var walk = items && items.syncopsWalk;
    if (walk && walk.active) showWalkStatus(walk);
    else showWalkStart();
  });
}

function startWalk() {
  /* Monetization scaffold (features.js): enforcement ships OFF, so
   * has() always returns true and this guard can never trigger today.
   * It marks where a future plan gate would land — see
   * MONETIZATION-SYSTEM-DESIGN-2026-12-05.md. */
  if (typeof window !== 'undefined' && window.SyncOpsFeatures && !window.SyncOpsFeatures.has('funnel_walk')) return;
  var parsed = normaliseDomain($('domainInput').value);
  if (!parsed) {
    setStatus('That doesn\'t look like a domain — try yourstore.com', true);
    return;
  }
  setStatus('Requesting permission for ' + parsed.host + '…');
  chrome.permissions.request({ origins: parsed.patterns }, function (granted) {
    if (chrome.runtime.lastError || !granted) {
      setStatus('Permission for ' + parsed.host + ' was not granted — the walk can\'t record without it.', true);
      return;
    }
    var scripts = [
      {
        id: WALK_SCRIPT_IDS[0], js: ['signatures.js', 'detector.js'],
        matches: parsed.patterns, world: 'MAIN', runAt: 'document_idle',
        persistAcrossSessions: false
      },
      {
        id: WALK_SCRIPT_IDS[1], js: ['walk-bridge.js'],
        matches: parsed.patterns, runAt: 'document_idle',
        persistAcrossSessions: false
      }
    ];
    chrome.scripting.unregisterContentScripts({ ids: WALK_SCRIPT_IDS }, function () {
      void chrome.runtime.lastError; /* not registered yet is fine */
      chrome.scripting.registerContentScripts(scripts, function () {
        if (chrome.runtime.lastError) {
          setStatus('Couldn\'t start recording: ' + chrome.runtime.lastError.message, true);
          chrome.permissions.remove({ origins: parsed.patterns }, function () {
            void chrome.runtime.lastError;
          });
          return;
        }
        var walk = {
          active: true, origin: parsed.origin, host: parsed.host,
          hosts: parsed.hosts, patterns: parsed.patterns,
          template: selectedWalkTemplate,
          startedAt: new Date().toISOString(), pages: []
        };
        chrome.storage.session.set({ syncopsWalk: walk }, function () {
          chrome.tabs.create({ url: parsed.origin });
          setStatus('Walk recording on ' + parsed.host + '. Browse the funnel in the new tab — ' +
            'home, a product, the cart, checkout — then reopen this popup and stop the walk.');
          showWalkStatus(walk);
        });
      });
    });
  });
}

function teardownWalk(walk, done) {
  chrome.scripting.unregisterContentScripts({ ids: WALK_SCRIPT_IDS }, function () {
    void chrome.runtime.lastError;
    chrome.permissions.remove({ origins: walk.patterns || [] }, function () {
      void chrome.runtime.lastError;
      chrome.storage.session.remove(['syncopsWalk'], function () { done(); });
    });
  });
}

function stopWalk() {
  chrome.storage.session.get(['syncopsWalk'], function (items) {
    var walk = items && items.syncopsWalk;
    if (!walk) { refreshWalkUI(); return; }
    teardownWalk(walk, function () {
      showWalkStart();
      renderWalkReport(walk);
      setStatus('Walk stopped — recording scripts unregistered and the permission for ' +
        walk.host + ' removed.');
    });
  });
}

function discardWalk() {
  chrome.storage.session.get(['syncopsWalk'], function (items) {
    var walk = items && items.syncopsWalk;
    if (!walk) { refreshWalkUI(); return; }
    teardownWalk(walk, function () {
      showWalkStart();
      $('walkReport').hidden = true;
      setStatus('Walk discarded — permission for ' + walk.host + ' removed, nothing kept.');
    });
  });
}

function renderWalkReport(walk) {
  var matrix = window.SyncOpsMatrix.buildMatrix(walk.pages || []);
  lastWalkText = buildWalkReportText(walk, matrix);

  $('walkReport').hidden = false;
  $('walkSummary').textContent = 'Walked ' + matrix.pageCount +
    (matrix.pageCount === 1 ? ' page' : ' pages') + ' on ' + walk.host + ' · ' +
    matrix.rows.length + ' event-capable platforms found.' +
    (matrix.sandboxPageCount > 0
      ? ' ' + matrix.sandboxPageCount + ' checkout page' +
        (matrix.sandboxPageCount === 1 ? '' : 's') +
        ' excluded as Web Pixels sandbox' + (matrix.sandboxPageCount === 1 ? '' : 'es') + '.'
      : '');

  var wrap = $('matrixWrap');
  wrap.textContent = '';
  var table = el('table', 'matrix');
  var thead = el('thead');
  var hrow = el('tr');
  hrow.appendChild(el('th', 'plat', 'Platform'));
  matrix.events.forEach(function (ev) {
    var th = el('th', null, window.SyncOpsMatrix.EVENT_CODES[ev]);
    th.title = ev;
    hrow.appendChild(th);
  });
  thead.appendChild(hrow);
  table.appendChild(thead);
  var tbody = el('tbody');
  if (matrix.rows.length === 0) {
    var tr = el('tr');
    var td = el('td', 'plat', 'No event-capable platform was found on any visited page.');
    td.colSpan = matrix.events.length + 1;
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
  matrix.rows.forEach(function (r) {
    var tr = el('tr');
    tr.appendChild(el('td', 'plat', r.name));
    matrix.events.forEach(function (ev) {
      var cell = el('td', r.eventsSeen[ev] ? 'yes' : 'no', r.eventsSeen[ev] ? '✓' : '—');
      cell.title = ev + (r.eventsSeen[ev] ? ' — observed' : ' — not observed');
      tr.appendChild(cell);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  wrap.appendChild(table);

  $('matrixLegend').textContent = 'Columns: ' + matrix.events.map(function (ev) {
    return window.SyncOpsMatrix.EVENT_CODES[ev] + ' = ' + ev;
  }).join(' · ') + '. Events are those observed during the walk; steps not visited are not audited.';

  var also = $('walkAlsoFound');
  also.textContent = '';
  if (matrix.alsoFound.length > 0) {
    also.appendChild(el('h2', 'group-title', 'Also found during the walk'));
    also.appendChild(el('p', 'unid-note',
      matrix.alsoFound.map(function (r) { return r.name; }).join(', ') +
      ' — these tools do not fire funnel events, so they are not matrix rows.'));
  }

  renderWalkIdConsistency(walk);

  var list = $('walkPageList');
  list.textContent = '';
  matrix.pages.forEach(function (p) {
    var row = el('div', 'walk-page');
    row.appendChild(document.createTextNode(p.url + ' '));
    row.appendChild(el('span', 'wp-found',
      p.checkoutSandbox
        ? '— Shopify checkout sandbox: pixels not observable from the browser'
        : '— ' + (p.platformsFound.length > 0 ? p.platformsFound.join(', ') : 'no known tags')));
    list.appendChild(row);
  });
}

function buildWalkReportText(walk, matrix) {
  var lines = [];
  lines.push('Pixel Lens by SyncOps — funnel walk report');
  lines.push('Site: ' + walk.host + ' (' + walk.origin + ')');
  lines.push('Started: ' + new Date(walk.startedAt).toUTCString());
  lines.push('Pages walked: ' + matrix.pageCount);
  lines.push('');
  lines.push('PAGES VISITED');
  matrix.pages.forEach(function (p) {
    lines.push('- ' + p.url);
    lines.push('  Found: ' + (p.platformsFound.length > 0 ? p.platformsFound.join(', ') : 'no known tags'));
    if (p.gtm && p.gtm.length > 0) lines.push('  GTM: ' + p.gtm.join(', '));
    if (p.unidentified && p.unidentified.length > 0) {
      lines.push('  Unidentified third-party scripts: ' + p.unidentified.join(', '));
    }
  });
  lines.push('');
  lines.push(window.SyncOpsMatrix.formatMatrixText(matrix));
  if (matrix.alsoFound.length > 0) {
    lines.push('');
    lines.push('ALSO FOUND DURING THE WALK (no funnel events to report)');
    matrix.alsoFound.forEach(function (r) { lines.push('- ' + r.name); });
  }
  lines.push('');
  lines.push('This auditor sees browser-side pixels on the pages visited. The server-side ' +
    'half — Conversions API — cannot be seen from a browser; it is verified inside ' +
    'each platform\'s own test tools.');
  lines.push('SyncOps Studio — ' + STUDIO_URL);
  return lines.join('\n');
}

/* ---------- v2.1: quality & proof (SyncOpsQuality, popup context) ---------- */

var Q = (typeof window !== 'undefined' && window.SyncOpsQuality) || null;
var lastQuality = null; /* { issues, consent, dedup, score } for the current audit */
var HISTORY_KEY = 'pa_history';
var HISTORY_CAP = 50;
var REPORT_KEY = 'pa_report_payload';
var CONSENT_KEYS = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];

function sigName(audit, sigId) {
  var all = ((audit && audit.tags) || []).concat((audit && audit.channels) || []);
  for (var i = 0; i < all.length; i++) {
    if ((all[i].id || all[i].key) === sigId) return all[i].name || sigId;
  }
  return sigId;
}

function qCall(fn) {
  try { return fn(); } catch (e) { return null; }
}

function computeQuality(result) {
  if (!Q) return null;
  var issues = qCall(function () { return Q.validatePayloads(result); }) || [];
  var consent = qCall(function () { return Q.decodeConsent(result); });
  var dedup = qCall(function () { return Q.dedupReadiness(result); }) || [];
  var score = qCall(function () { return Q.healthScore(result, issues); });
  return { issues: issues, consent: consent, dedup: dedup, score: score };
}

/* ---------- v3 Wave 2: fix steps, duplicate explainers, consent test,
   live watcher, walk ID consistency (all SyncOpsQuality-guarded) ---------- */

var currentDupMap = null; /* sigId -> duplicateExplainers entry, per render */
var CONSENT_BASELINE_KEY = 'pa_consent_baseline';
var consentBaseline = null; /* { audit, ts } */
var LIVE_EVENTS_KEY = 'pa_live_events';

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
  var btn = el('button', 'link-btn fix-toggle', 'How to fix');
  btn.type = 'button';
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
  var section = $('blockedSection');
  var list = $('blockedList');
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

/* Under a duplicate warning: the FIX_LIBRARY steps for DUPLICATE plus the
 * engine's likely-source lines for that platform. Anything else: nothing. */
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

/* ----- reject-all consent test ----- */

function consentTestAvailable() {
  return !!(Q && typeof Q.consentTestDiff === 'function');
}

function refreshConsentTestUI() {
  var block = $('consentTest');
  if (!block) return;
  if (!consentTestAvailable()) { block.hidden = true; return; }
  block.hidden = false;
  var has = !!consentBaseline;
  $('consentTestStartBtn').hidden = has;
  $('consentTestStep').hidden = !has;
  $('consentTestCompareBtn').hidden = !has;
  $('consentTestEndBtn').hidden = !has;
  if (!has) $('consentTestResults').textContent = '';
}

function loadConsentBaseline() {
  if (!chrome.storage || !chrome.storage.session) { refreshConsentTestUI(); return; }
  chrome.storage.session.get([CONSENT_BASELINE_KEY], function (items) {
    void chrome.runtime.lastError;
    var saved = items && items[CONSENT_BASELINE_KEY];
    if (saved && saved.audit) consentBaseline = saved;
    refreshConsentTestUI();
  });
}

function startConsentTest() {
  if (!lastResult) return;
  consentBaseline = { audit: storedAuditCopy(lastResult), ts: new Date().toISOString() };
  $('consentTestResults').textContent = '';
  if (chrome.storage && chrome.storage.session) {
    var obj = {};
    obj[CONSENT_BASELINE_KEY] = consentBaseline;
    chrome.storage.session.set(obj, function () { void chrome.runtime.lastError; });
  }
  refreshConsentTestUI();
}

function endConsentTest() {
  consentBaseline = null;
  if (chrome.storage && chrome.storage.session) {
    chrome.storage.session.remove([CONSENT_BASELINE_KEY], function () {
      void chrome.runtime.lastError;
    });
  }
  refreshConsentTestUI();
}

function compareConsentTest() {
  if (!consentBaseline) return;
  if (!activeTab || !activeTab.id || !isAuditableUrl(activeTab.url)) {
    setStatus('Open the site you are testing, then press Compare.', true);
    return;
  }
  var btn = $('consentTestCompareBtn');
  btn.disabled = true;
  setStatus('Re-auditing after reject…');
  auditActiveTab(function (result, err) {
    btn.disabled = false;
    if (err) { setStatus(err, true); return; }
    setStatus('');
    var before = consentBaseline.audit;
    render(result);
    renderConsentTestDiff(before, result);
    refreshConsentTestUI();
  });
}

function renderConsentTestDiff(before, after) {
  var wrap = $('consentTestResults');
  wrap.textContent = '';
  var diff = qCall(function () { return Q.consentTestDiff(before, after); });
  if (!diff) return;
  function nameFor(id) {
    var n = sigName(after, id);
    if (n === id) n = sigName(before, id);
    return n;
  }
  function line(label, ids, cls) {
    if (!ids || ids.length === 0) return;
    var row = el('div', 'consent-diff-row ' + cls);
    row.appendChild(el('span', 'consent-diff-label', label + ': '));
    row.appendChild(document.createTextNode(
      ids.map(function (id) { return nameFor(id); }).join(', ')));
    wrap.appendChild(row);
  }
  line('Kept firing after reject', diff.keptFiring, 'leak');
  line('Stopped', diff.stoppedFiring, 'stopped');
  line('New after reject', diff.newAfterReject, 'new');
  if (wrap.childNodes.length === 0) {
    wrap.appendChild(el('div', 'consent-diff-row',
      'Nothing fired in either audit — nothing to compare.'));
  }
}

/* ----- live event watcher ----- */

function watchErrorLine(text) {
  var e = $('watchError');
  if (!text) { e.hidden = true; e.textContent = ''; return; }
  e.hidden = false;
  e.textContent = text;
}

function setWatchUI(watching) {
  $('watchStartBtn').hidden = watching;
  $('watchStopBtn').hidden = !watching;
  $('watchStatus').hidden = !watching;
}

function startWatch() {
  watchErrorLine('');
  if (!chrome.scripting || !chrome.scripting.executeScript) {
    watchErrorLine('Live watching is not available in this browser.');
    return;
  }
  if (!activeTab || !activeTab.id || !isAuditableUrl(activeTab.url)) {
    watchErrorLine('Open a normal website first — browser pages can\'t be watched.');
    return;
  }
  if (chrome.storage && chrome.storage.session) {
    var obj = {};
    obj[LIVE_EVENTS_KEY] = [];
    chrome.storage.session.set(obj, function () { void chrome.runtime.lastError; });
  }
  var tabId = activeTab.id;
  chrome.scripting.executeScript(
    { target: { tabId: tabId }, world: 'MAIN', files: ['watcher.js'] },
    function () {
      if (chrome.runtime.lastError) {
        watchErrorLine('Couldn\'t start watching on this page: ' + chrome.runtime.lastError.message);
        return;
      }
      /* watch-bridge.js runs in the default (ISOLATED) world. */
      chrome.scripting.executeScript(
        { target: { tabId: tabId }, files: ['watch-bridge.js'] },
        function () {
          if (chrome.runtime.lastError) {
            watchErrorLine('Couldn\'t start watching on this page: ' + chrome.runtime.lastError.message);
            return;
          }
          setWatchUI(true);
        }
      );
    }
  );
}

function stopWatch() {
  if (activeTab && activeTab.id && chrome.scripting && chrome.scripting.executeScript) {
    chrome.scripting.executeScript(
      {
        target: { tabId: activeTab.id }, world: 'MAIN',
        func: function () { window.__syncopsWatchStop = true; }
      },
      function () { void chrome.runtime.lastError; }
    );
  }
  setWatchUI(false);
}

/* ----- walk ID consistency ----- */

function renderWalkIdConsistency(walk) {
  var wrap = $('walkIdConsistency');
  wrap.textContent = '';
  if (!Q || typeof Q.idConsistency !== 'function') return;
  var pages = walk.pages || [];
  if (pages.length < 2) return;
  var steps = pages.map(function (p) {
    return {
      label: p.url, url: p.url,
      audit: {
        tags: (p.platforms || []).map(function (pl) {
          return { id: pl.id, found: true, ids: pl.ids || [] };
        })
      }
    };
  });
  var rows = qCall(function () { return Q.idConsistency(steps); });
  if (!Array.isArray(rows) || rows.length === 0) return;
  var nameById = {};
  pages.forEach(function (p) {
    (p.platforms || []).forEach(function (pl) {
      if (pl && pl.id) nameById[pl.id] = pl.name || pl.id;
    });
  });
  wrap.appendChild(el('h2', 'group-title', 'ID consistency across the walk'));
  var inconsistent = rows.filter(function (r) { return r && r.consistent === false; });
  if (inconsistent.length === 0) {
    wrap.appendChild(el('p', 'idc-ok', '✓ Same IDs on every page walked'));
    return;
  }
  inconsistent.forEach(function (r) {
    var row = el('div', 'idc-row');
    row.appendChild(el('div', 'idc-name',
      (nameById[r.sigId] || r.sigId) + ' — different IDs on different pages'));
    var labels = Object.keys(r.perStep || {});
    var ref = null;
    labels.forEach(function (label) {
      var ids = (r.perStep[label] || []).slice().sort().join(',');
      if (ref === null) { ref = ids; return; }
      if (ids !== ref) {
        var line = el('div', 'idc-step');
        line.appendChild(el('span', 'idc-step-label', label + ': '));
        line.appendChild(document.createTextNode(
          (r.perStep[label] || []).join(', ') || 'none'));
        row.appendChild(line);
      }
    });
    wrap.appendChild(row);
  });
}

function renderScore(result, bundle) {
  var section = $('scoreSection');
  if (!bundle.score) { section.hidden = true; return; }
  section.hidden = false;
  var s = bundle.score;
  var num = $('scoreNum');
  num.textContent = String(s.score);
  num.className = 'score-num' + (s.score >= 80 ? '' : s.score >= 50 ? ' mid' : ' low');
  $('scoreGrade').textContent = s.grade || '';
  var bd = $('scoreBreakdown');
  bd.textContent = '';
  (s.breakdown || []).forEach(function (line) {
    var row = el('div', 'score-line');
    row.appendChild(el('span', null, line.label + (line.note ? ' — ' + line.note : '')));
    row.appendChild(el('span', 'pts', line.points + ' / ' + line.max));
    bd.appendChild(row);
  });
  var list = $('rubricList');
  list.textContent = '';
  (Q.RUBRIC || []).forEach(function (r) {
    var row = el('div', 'rubric-row');
    row.appendChild(el('span', null, r.rule));
    row.appendChild(el('span', 'pts', r.points + ' pts'));
    list.appendChild(row);
  });
}

function renderPayload(result, bundle) {
  var list = $('payloadList');
  list.textContent = '';
  /* The "look complete" line is earned, not default: it shows only
   * when at least one purchase/checkout event was actually observed
   * AND no issue was raised on it. With zero observed purchases the
   * honest line is "nothing to validate yet" — a homepage audit must
   * never claim its (unobserved) purchase payloads are complete. */
  var observed = 0;
  if (Q && typeof Q.purchaseEventsObserved === 'function') {
    observed = qCall(function () { return Q.purchaseEventsObserved(result); }) || 0;
  }
  var emptyEl = $('payloadEmpty');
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
  var wrap = $('consentRows');
  wrap.textContent = '';
  var notes = $('consentNotes');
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
  refreshConsentTestUI();
}

function renderDedup(result, bundle) {
  var list = $('dedupList');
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

function renderCantSee() {
  var list = $('cantSeeList');
  list.textContent = '';
  var items = qCall(function () { return Q.cantSeeChecklist(); }) || [];
  items.forEach(function (item) {
    var row = el('div', 'cantsee-row');
    row.appendChild(el('div', 'cantsee-item', item.item));
    if (item.why) row.appendChild(el('div', 'cantsee-why', item.why));
    var door = el('button', 'cantsee-door',
      'Checked properly in the Deep Test' + (item.service ? ' — ' + item.service : '') + ' →');
    door.type = 'button';
    door.addEventListener('click', function () { chrome.tabs.create({ url: DEEP_TEST_URL }); });
    row.appendChild(door);
    list.appendChild(row);
  });
}

/* ----- history (chrome.storage.local, this device only) ----- */

/* v3.1.1: history persists a STRIPPED copy of the audit — event names,
 * platforms, parameter keys and shapes, never parameter values (a value
 * can be a customer's email or an order total). The live result the user
 * is looking at is never touched. If the quality engine is somehow
 * unavailable, fall back to dropping the parameter carriers entirely
 * rather than storing raw values. (Identical helper in panel.js.) */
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

function loadHistory(cb) {
  if (!chrome.storage || !chrome.storage.local) { cb([]); return; }
  chrome.storage.local.get([HISTORY_KEY], function (items) {
    void chrome.runtime.lastError;
    cb(items && Array.isArray(items[HISTORY_KEY]) ? items[HISTORY_KEY] : []);
  });
}

function latestForHost(entries, host) {
  for (var i = entries.length - 1; i >= 0; i--) {
    if (entries[i].host === host) return entries[i];
  }
  return null;
}

function diffItemText(audit, item) {
  if (item === null || item === undefined) return '';
  if (typeof item === 'string') return item;
  if (item.message) return item.message;
  if (item.name) return item.name;
  if (item.sigId) return sigName(audit, item.sigId) + (item.event ? ' — ' + item.event : '');
  if (item.id) return sigName(audit, item.id);
  return String(item);
}

function diffLine(label, items, audit) {
  if (!items || items.length === 0) return null;
  return label + ': ' + items.map(function (i) { return diffItemText(audit, i); }).join(', ');
}

function renderDiff(result, bundle, entries) {
  var box = $('diffSummary');
  box.textContent = '';
  box.hidden = true;
  if (!Q || typeof Q.diffAudits !== 'function') return;
  var prev = latestForHost(entries, result.host);
  if (!prev) return;
  var diff = qCall(function () {
    return Q.diffAudits(prev.audit, result, prev.issues || [], bundle.issues);
  });
  if (!diff) return;
  box.hidden = false;
  box.appendChild(el('h3', null,
    'Changes since last audit — ' + new Date(prev.ts).toLocaleString()));
  [
    diffLine('Tags added', diff.addedTags, result),
    diffLine('Tags removed', diff.removedTags, prev.audit),
    diffLine('Events added', diff.addedEvents, result),
    diffLine('Events removed', diff.removedEvents, prev.audit),
    diffLine('Issues fixed', diff.fixedIssues, prev.audit),
    diffLine('New issues', diff.newIssues, result)
  ].forEach(function (line) { if (line) box.appendChild(el('p', null, line)); });
  var delta = typeof diff.scoreDelta === 'number' ? diff.scoreDelta
    : (bundle.score && prev.score && typeof bundle.score.score === 'number' &&
       typeof prev.score.score === 'number')
      ? bundle.score.score - prev.score.score : null;
  if (delta !== null && delta !== 0) {
    var p = el('p', null, 'Health score ');
    p.appendChild(el('span', delta > 0 ? 'up' : 'down',
      (delta > 0 ? '+' : '') + delta));
    p.appendChild(document.createTextNode(' since the last audit of this site.'));
    box.appendChild(p);
  } else if (delta === 0) {
    box.appendChild(el('p', null, 'Health score unchanged since the last audit of this site.'));
  }
}

function renderHistoryList(entries) {
  var list = $('historyList');
  list.textContent = '';
  if (entries.length === 0) {
    list.appendChild(el('p', 'history-empty', 'No saved audits yet.'));
    return;
  }
  var lastHost = null;
  for (var i = entries.length - 1; i >= 0; i--) {
    (function (entry, idx) {
      if (entry.host !== lastHost) {
        lastHost = entry.host;
        list.appendChild(el('p', 'history-host', entry.host || 'unknown host'));
        if (entry.host) list.appendChild(buildRemindControls(entry.host));
      }
      var row = el('div', 'history-row');
      row.appendChild(el('span', 'history-date', new Date(entry.ts).toLocaleString()));
      row.appendChild(el('span', 'history-score',
        entry.score && typeof entry.score.score === 'number' ? entry.score.score + ' / 100' : '—'));
      var view = el('button', 'history-view', 'View');
      view.type = 'button';
      view.addEventListener('click', function () {
        chrome.tabs.create({
          url: chrome.runtime.getURL('report.html') + '?history=' + idx
        });
      });
      row.appendChild(view);
      list.appendChild(row);
    })(entries[i], i);
  }
}

function saveCurrentAudit() {
  if (!lastResult || !lastQuality) return;
  loadHistory(function (entries) {
    entries.push({
      ts: new Date().toISOString(),
      url: lastResult.url || '',
      host: lastResult.host || '',
      audit: storedAuditCopy(lastResult),
      issues: lastQuality.issues || [],
      score: lastQuality.score || null
    });
    while (entries.length > HISTORY_CAP) entries.shift();
    var obj = {};
    obj[HISTORY_KEY] = entries;
    chrome.storage.local.set(obj, function () {
      void chrome.runtime.lastError;
      var btn = $('saveAuditBtn');
      btn.textContent = 'Saved ✓';
      btn.disabled = true;
      renderHistoryList(entries);
    });
  });
}

/* ----- exports ----- */

function downloadText(text, filename, mime) {
  var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}

function exportStamp(result) {
  var host = (result.host || 'site').replace(/[^a-z0-9.-]+/gi, '_');
  var day = new Date(result.auditedAt || Date.now()).toISOString().slice(0, 10);
  return 'pixel-audit-' + host + '-' + day;
}

function openClientReport() {
  if (!lastResult) return;
  /* Monetization scaffold guard — never triggers while enforcement is
   * off (features.js); see startWalk() for the pattern's rationale. */
  if (typeof window !== 'undefined' && window.SyncOpsFeatures && !window.SyncOpsFeatures.has('client_report')) return;
  var payload = {
    audit: storedAuditCopy(lastResult),
    issues: lastQuality ? lastQuality.issues : [],
    score: lastQuality ? lastQuality.score : null,
    consent: lastQuality ? lastQuality.consent : null,
    dedup: lastQuality ? lastQuality.dedup : [],
    savedAt: new Date().toISOString()
  };
  var open = function () {
    chrome.tabs.create({ url: chrome.runtime.getURL('report.html') });
  };
  if (chrome.storage && chrome.storage.local) {
    var obj = {};
    obj[REPORT_KEY] = payload;
    chrome.storage.local.set(obj, function () { void chrome.runtime.lastError; open(); });
  } else {
    open();
  }
}

function renderQuality(result) {
  var wrap = $('qualitySections');
  if (!Q) { wrap.hidden = true; lastQuality = null; return; }
  var bundle = computeQuality(result);
  lastQuality = bundle;
  if (!bundle) { wrap.hidden = true; return; }
  wrap.hidden = false;
  renderScore(result, bundle);
  renderPayload(result, bundle);
  renderConsent(result, bundle);
  renderDedup(result, bundle);
  renderCantSee();
  var btn = $('saveAuditBtn');
  btn.disabled = false;
  btn.textContent = 'Save this audit';
  loadHistory(function (entries) {
    renderDiff(result, bundle, entries);
    renderHistoryList(entries);
  });
}

/* ---------- v3: tech stack summary + last-audit hand-off to the panel ---------- */

var LAST_AUDIT_KEY = 'pa_last_audit';
var popupStackMatcher = null; /* built lazily, once */

function getPopupStackMatcher() {
  if (popupStackMatcher) return popupStackMatcher;
  if (typeof SyncOpsStack === 'undefined' || typeof SyncOpsStackData === 'undefined') return null;
  if (!SyncOpsStackData || !Array.isArray(SyncOpsStackData.STACK)) return null;
  try {
    if (typeof SyncOpsStack.createMatcher === 'function') {
      popupStackMatcher = SyncOpsStack.createMatcher(SyncOpsStackData.STACK);
    } else if (typeof SyncOpsStack.buildIndex === 'function' &&
               typeof SyncOpsStack.match === 'function') {
      var index = SyncOpsStack.buildIndex(SyncOpsStackData.STACK);
      popupStackMatcher = {
        match: function (ctx) { return SyncOpsStack.match(ctx, index); }
      };
    }
  } catch (e) {
    return null;
  }
  return popupStackMatcher;
}

function renderStackSummary(result) {
  var section = $('stackSection');
  var top = $('stackTop');
  var note = $('stackNote');
  section.hidden = false;
  top.textContent = '';
  note.textContent = '';

  if (!result.stackCtx) {
    note.textContent = 'Stack data unavailable on this page.';
    return [];
  }
  var matcher = getPopupStackMatcher();
  if (!matcher) {
    note.textContent = 'Stack profiler unavailable in this build.';
    return [];
  }
  var detections = [];
  try { detections = matcher.match(result.stackCtx) || []; } catch (e) { detections = []; }

  detections.slice(0, 8).forEach(function (d) {
    var row = el('div', 'stack-line');
    row.appendChild(el('span', 'stack-line-name', d.name || d.id || 'unknown'));
    row.appendChild(el('span', 'stack-line-cat', d.category || ''));
    top.appendChild(row);
  });
  if (detections.length > 8) {
    note.textContent = '+' + (detections.length - 8) + ' more in the side panel — ' +
      'with the evidence that proved each one.';
  } else if (detections.length > 0) {
    note.textContent = detections.length +
      (detections.length === 1 ? ' technology' : ' technologies') +
      ' detected — the side panel shows the evidence for each.';
  } else {
    note.textContent = 'No technologies in the current dataset matched this page.';
  }
  return detections;
}

/* ---------- Shopify checkout (v3.3.0) ---------- */

/*
 * renderShopify mirrors the side panel's section (panel.js): the
 * checkout era, the signals that proved Shopify, and the deadline
 * note — plus, on a checkout sandbox page, the Web Pixels explainer
 * that replaces the "not found" verdict. Hidden on non-Shopify pages.
 */
function renderShopify(result, shopifyInfo) {
  var sec = $('shopifySection');
  var wrap = $('shopifyBox');
  wrap.textContent = '';
  if (!shopifyInfo || !shopifyInfo.isShopify) { sec.hidden = true; return; }
  sec.hidden = false;
  var card = el('div', 'signal-card');
  if (shopifyInfo.checkoutSandbox) {
    var srow = el('div', 'state-row');
    srow.appendChild(el('span', 'state-name', 'Checkout sandbox'));
    srow.appendChild(el('span', 'state-val unseen', 'pixels not observable here'));
    card.appendChild(srow);
    if (shopifyInfo.sandboxNote) {
      card.appendChild(el('p', 'q-note', String(shopifyInfo.sandboxNote)));
    }
  }
  if (shopifyInfo.checkoutEra) {
    var row = el('div', 'state-row');
    row.appendChild(el('span', 'state-name', 'Checkout era'));
    row.appendChild(el('span', 'state-val granted', String(shopifyInfo.checkoutEra)));
    card.appendChild(row);
  }
  (shopifyInfo.signals || []).forEach(function (x) {
    card.appendChild(el('p', 'evidence-line', String(x)));
  });
  if (shopifyInfo.note) card.appendChild(el('p', 'q-note', String(shopifyInfo.note)));
  wrap.appendChild(card);
}

function saveLastAudit(result) {
  if (!chrome.storage || !chrome.storage.local) return;
  var obj = {};
  obj[LAST_AUDIT_KEY] = storedAuditCopy(result);
  chrome.storage.local.set(obj, function () { void chrome.runtime.lastError; });
}

function openSidePanel() {
  try {
    if (!chrome.sidePanel || !chrome.sidePanel.open) return;
    chrome.windows.getCurrent(function (win) {
      if (!win || typeof win.id !== 'number') return;
      try {
        var p = chrome.sidePanel.open({ windowId: win.id });
        if (p && typeof p.catch === 'function') p.catch(function () { /* ignore */ });
      } catch (e) { /* sidePanel unavailable */ }
    });
  } catch (e) { /* sidePanel unavailable */ }
}

/* ---------- init ---------- */

document.addEventListener('DOMContentLoaded', function () {
  try {
    $('versionText').textContent = 'v' + chrome.runtime.getManifest().version;
  } catch (e) { /* manifest unavailable — leave the placeholder */ }

  initTheme();
  $('themeToggle').addEventListener('click', toggleTheme);
  renderReminderBanner();

  var templateChips = document.querySelectorAll('#walkTemplates .template-chip');
  Array.prototype.forEach.call(templateChips, function (chip) {
    chip.addEventListener('click', function () {
      selectWalkTemplate(chip.getAttribute('data-template'), true);
    });
  });
  refreshTemplateChips();
  if (chrome.storage && chrome.storage.session) {
    chrome.storage.session.get([WALK_TEMPLATE_KEY], function (items) {
      void chrome.runtime.lastError;
      var saved = items && items[WALK_TEMPLATE_KEY];
      if (saved && WALK_TEMPLATES[saved]) selectWalkTemplate(saved, false);
    });
  }

  $('auditBtn').addEventListener('click', runAudit);
  $('openPanelBtn').addEventListener('click', openSidePanel);
  $('rubricToggle').addEventListener('click', function () {
    var list = $('rubricList');
    var open = list.hidden;
    list.hidden = !open;
    $('rubricToggle').setAttribute('aria-expanded', String(open));
    $('rubricToggle').textContent = open ? 'Hide the scoring rubric' : 'How this score works';
  });
  $('saveAuditBtn').addEventListener('click', saveCurrentAudit);
  $('exportCsvBtn').addEventListener('click', function () {
    if (!lastResult || !lastQuality || !Q || typeof Q.toCSV !== 'function') return;
    var csv = qCall(function () { return Q.toCSV(lastResult, lastQuality.issues, lastQuality.score); });
    if (csv) downloadText(csv, exportStamp(lastResult) + '.csv', 'text/csv;charset=utf-8');
  });
  $('exportJsonBtn').addEventListener('click', function () {
    if (!lastResult || !lastQuality || !Q || typeof Q.toJSON !== 'function') return;
    var json = qCall(function () {
      return Q.toJSON(lastResult, lastQuality.issues, lastQuality.score,
        lastQuality.consent, lastQuality.dedup);
    });
    if (json) downloadText(json, exportStamp(lastResult) + '.json', 'application/json;charset=utf-8');
  });
  $('exportPdfBtn').addEventListener('click', openClientReport);
  $('copyBtn').addEventListener('click', function () {
    if (lastResult) copyText(buildReport(lastResult), $('copyBtn'), 'Copied ✓');
  });
  $('ctaBtn').addEventListener('click', function () {
    chrome.tabs.create({ url: DEEP_TEST_URL });
  });
  $('ctaBtn2').addEventListener('click', function () {
    chrome.tabs.create({ url: DEEP_TEST_URL });
  });
  $('updatesLink').addEventListener('click', function (e) {
    e.preventDefault();
    chrome.tabs.create({ url: EXTENSION_PAGE_URL });
  });
  $('servicesLink').addEventListener('click', function (e) {
    e.preventDefault();
    chrome.tabs.create({ url: SERVICES_URL });
  });
  $('consentTestStartBtn').addEventListener('click', startConsentTest);
  $('consentTestCompareBtn').addEventListener('click', compareConsentTest);
  $('consentTestEndBtn').addEventListener('click', endConsentTest);
  $('watchStartBtn').addEventListener('click', startWatch);
  $('watchStopBtn').addEventListener('click', stopWatch);
  loadConsentBaseline();
  $('walkBtn').addEventListener('click', startWalk);
  $('stopWalkBtn').addEventListener('click', stopWalk);
  $('discardWalkBtn').addEventListener('click', discardWalk);
  $('copyWalkBtn').addEventListener('click', function () {
    if (lastWalkText) copyText(lastWalkText, $('copyWalkBtn'), 'Copied ✓');
  });

  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area === 'session' && changes.syncopsWalk) {
        var w = changes.syncopsWalk.newValue;
        if (w && w.active) showWalkStatus(w);
      }
    });
  }
  refreshWalkUI();

  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    activeTab = tabs && tabs[0] ? tabs[0] : null;
    if (activeTab && activeTab.url) {
      var host = activeTab.url;
      try { host = new URL(activeTab.url).hostname || activeTab.url; } catch (e) { /* keep raw */ }
      $('hostLine').textContent = 'Current page: ' + host;
      if (!isAuditableUrl(activeTab.url)) {
        setStatus('This page can\'t be audited — browser pages (chrome://), the Web Store ' +
          'and new-tab pages don\'t expose their pixels. Open a normal website and try again.', true);
      }
    }
  });
});
