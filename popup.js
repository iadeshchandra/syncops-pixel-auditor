/*
 * SyncOps Pixel Auditor — popup logic (v2).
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
var EXTENSION_PAGE_URL = 'https://syncopsstudio.web.app/extensions/pixel-auditor';
var CORE_IDS = ['meta', 'google', 'tiktok', 'pinterest', 'snapchat', 'reddit', 'bing'];
var CATEGORY_ORDER = ['Ad platform', 'Analytics', 'Tag manager', 'Experience & CRM', 'Consent', 'Chat'];
var WALK_SCRIPT_IDS = ['syncops-walk-detector', 'syncops-walk-bridge'];

var lastResult = null;
var activeTab = null;
var lastWalkText = null;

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

function renderChannelRow(channel, found) {
  var row = el('div', 'row' + (found ? '' : ' missing'));
  var head = el('div', 'row-head');
  head.appendChild(el('span', 'dot ' + (found ? 'on' : 'off')));
  head.appendChild(el('span', 'row-name', channel.name));
  head.appendChild(el('span', 'row-ident', channel.identifier));
  if (found && channel.signals) head.appendChild(signalChips(channel.signals));
  row.appendChild(head);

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
    });
  }
  return row;
}

function renderExtraTags(result) {
  var extras = (result.tags || []).filter(function (t) {
    return t.found && CORE_IDS.indexOf(t.id) < 0;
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
      });
      groups.appendChild(row);
    });
  });
}

function render(result) {
  lastResult = result;
  $('results').hidden = false;

  var cov = $('coverage');
  cov.textContent = '';
  cov.appendChild(el('span', 'cov-num',
    result.coverage.found + ' of ' + result.coverage.total));
  cov.appendChild(document.createTextNode(' channels found on this page'));
  if (result.tagCoverage) {
    cov.appendChild(el('span', 'row-ident',
      ' · ' + result.tagCoverage.found + ' of ' + result.tagCoverage.total + ' known tags overall'));
  }

  var foundList = $('foundList');
  var missingList = $('missingList');
  foundList.textContent = '';
  missingList.textContent = '';
  result.channels.forEach(function (channel) {
    (channel.found ? foundList : missingList).appendChild(renderChannelRow(channel, channel.found));
  });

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

  var unid = $('unidentifiedSection');
  if (result.unidentified && result.unidentified.length > 0) {
    unid.hidden = false;
    $('unidentifiedList').textContent = result.unidentified.join(', ');
  } else {
    unid.hidden = true;
    $('unidentifiedList').textContent = '';
  }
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
  lines.push('SyncOps Pixel Auditor — audit report');
  lines.push('Site: ' + (result.host || result.url || 'unknown'));
  lines.push('Page: ' + (result.url || ''));
  lines.push('Date: ' + new Date(result.auditedAt).toUTCString());
  lines.push('Coverage: ' + result.coverage.found + ' of ' + result.coverage.total + ' core channels found' +
    (result.tagCoverage ? ' · ' + result.tagCoverage.found + ' of ' + result.tagCoverage.total + ' known tags overall' : ''));
  lines.push('');
  lines.push('FOUND');
  result.channels.filter(function (c) { return c.found; }).forEach(function (c) {
    lines.push(channelLine(c));
    if (c.events && c.events.length > 0) lines.push('  Events seen: ' + c.events.join(', '));
    (c.warnings || []).forEach(function (w) { lines.push('  Warning: ' + w); });
  });
  lines.push('');
  lines.push('NOT FOUND');
  result.channels.filter(function (c) { return !c.found; }).forEach(function (c) {
    lines.push('- ' + c.name + ' (' + c.identifier + ')');
  });

  var extras = (result.tags || []).filter(function (t) {
    return t.found && CORE_IDS.indexOf(t.id) < 0;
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

  chrome.scripting.executeScript(
    { target: { tabId: activeTab.id }, world: 'MAIN', files: ['signatures.js', 'detector.js'] },
    function () {
      if (chrome.runtime.lastError) {
        btn.disabled = false;
        setStatus('Couldn\'t audit this page: ' + chrome.runtime.lastError.message, true);
        return;
      }
      chrome.scripting.executeScript(
        {
          target: { tabId: activeTab.id }, world: 'MAIN',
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
        }
      );
    }
  );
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
    matrix.rows.length + ' event-capable platforms found.';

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

  var list = $('walkPageList');
  list.textContent = '';
  matrix.pages.forEach(function (p) {
    var row = el('div', 'walk-page');
    row.appendChild(document.createTextNode(p.url + ' '));
    row.appendChild(el('span', 'wp-found',
      '— ' + (p.platformsFound.length > 0 ? p.platformsFound.join(', ') : 'no known tags')));
    list.appendChild(row);
  });
}

function buildWalkReportText(walk, matrix) {
  var lines = [];
  lines.push('SyncOps Pixel Auditor — funnel walk report');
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

/* ---------- init ---------- */

document.addEventListener('DOMContentLoaded', function () {
  $('auditBtn').addEventListener('click', runAudit);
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
