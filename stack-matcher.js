/*
 * SyncOps Stack Profiler — fingerprint matcher (prototype, v3 exploration).
 *
 * The profiler half of the combined extension: given ONE collected signal
 * bundle from a page (the same bundle the pixel auditor already collects),
 * decide which technologies from a fingerprint dataset are present, with
 * what confidence, and on what evidence. Schema: see SCHEMA.md in this
 * folder. The shape follows the Wappalyzer/webappanalyzer standard (per-
 * signal patterns, per-signal confidence weights, version capture,
 * implies/excludes) — the DATA is authored by SyncOps, never vendored.
 *
 * Performance design (the whole point of this prototype — see bench.mjs):
 *   - Indexes are built ONCE per dataset (buildIndex) and reused for every
 *     page. Regexes are compiled at index build and cached in the index;
 *     nothing is parsed or compiled per page or per tab.
 *   - Globals and DOM selectors are presence sets: Map lookups, no regex.
 *   - Script and cookie patterns are literal substrings. Each pattern
 *     contributes ONE required literal token (its longest alphanumeric
 *     run); all tokens of a signal type are compiled into a single
 *     Aho–Corasick automaton, so one pass over the page's combined URL /
 *     cookie text finds every token that occurs. A pattern is only ever
 *     verified (an exact substring test) when its token was found — and
 *     a token is a substring of its pattern, so a pattern that truly
 *     matches can never be skipped. Patterns with no usable token
 *     (< 3 chars) sit on a short always-verify list.
 *   - Resource hosts use an inverted index keyed by host (and by file
 *     basename for self-hosted entries like matomo.php): each resource
 *     URL looks up its own hostname and parent-domain suffixes only.
 *   - Meta patterns are bucketed by meta name; only names actually
 *     present on the page are ever tested.
 *
 * Confidence: each signal TYPE that fires contributes its weight once
 * (fp.confidence[type], or the defaults below when the key is absent and
 * the fingerprint does use that signal type). A technology is reported
 * when its combined confidence reaches 100; the reported value is capped
 * at 100. Confidence is evidence strength — it is shown to the user as
 * the signals that fired, never as a health grade.
 *
 * Pure functions: no DOM, no chrome APIs, no network. Loaded by the
 * extension (injected / side panel) and required directly by bench.mjs.
 */
(function (global) {
  'use strict';

  var THRESHOLD = 100;
  var DEFAULT_CONFIDENCE = {
    global: 100, script: 80, resource: 60, meta: 90, cookie: 70, dom: 50
  };
  var MAX_EVIDENCE_PER_TYPE = 3;

  /* ---------- URL helpers (same rules as signatures.js) ---------- */

  function parseUrl(url) {
    try {
      var u = new URL(String(url));
      return { hostname: (u.hostname || '').toLowerCase(), pathname: u.pathname || '/' };
    } catch (e) {
      var m = String(url).match(/^[a-z][a-z0-9+.-]*:\/\/([^/?#]+)([^?#]*)/i);
      if (!m) return { hostname: '', pathname: '' };
      return { hostname: m[1].split(':')[0].toLowerCase(), pathname: m[2] || '/' };
    }
  }
  function hostOf(url) { return parseUrl(url).hostname; }

  /*
   * Does one resource-log URL satisfy one resourceHosts entry?
   * Identical rules to signatures.js matchResourceEntry:
   *   'host'       → hostname equals the entry or is a subdomain of it
   *   'host/path'  → host rule above, and the path equals the entry's
   *                  path or continues below it
   *   'file.php'   → the path's basename equals the entry (self-hosted)
   */
  function matchResourceEntry(url, entry) {
    if (!url || !entry) return false;
    var p = parseUrl(url);
    if (!p.hostname) return false;
    if (entry.indexOf('/') >= 0) {
      var cut = entry.indexOf('/');
      var entryHost = entry.slice(0, cut);
      var entryPath = entry.slice(cut);
      var hostOk = p.hostname === entryHost ||
        p.hostname.slice(-(entryHost.length + 1)) === '.' + entryHost;
      var pathOk = p.pathname === entryPath ||
        p.pathname.indexOf(entryPath + '/') === 0;
      return hostOk && pathOk;
    }
    if (/\.(php|js|aspx|ashx)$/i.test(entry)) {
      var base = p.pathname.split('/').pop() || '';
      return base === entry;
    }
    return p.hostname === entry || p.hostname.slice(-(entry.length + 1)) === '.' + entry;
  }

  /* The bucket key a resourceHosts entry is indexed under: its host, or
   * 'file:<basename>' for self-hosted file entries. Verification of a
   * candidate always re-runs matchResourceEntry, so bucketing only needs
   * to be a superset of true matches. */
  function resourceEntryKey(entry) {
    if (entry.indexOf('/') >= 0) return 'host:' + entry.slice(0, entry.indexOf('/')).toLowerCase();
    if (/\.(php|js|aspx|ashx)$/i.test(entry)) return 'file:' + entry.toLowerCase();
    return 'host:' + entry.toLowerCase();
  }

  /* ---------- literal-token extraction (the pre-filter) ---------- */

  /*
   * The longest run of [a-z0-9] in the pattern, lowercased — a substring
   * of the pattern itself, so if the pattern occurs in the page text the
   * token MUST occur there too (necessary condition, never sufficient:
   * candidates are always verified with an exact substring test).
   * Returns null when no run of >= 3 chars exists.
   */
  function literalToken(pattern) {
    var runs = String(pattern).toLowerCase().match(/[a-z0-9]+/g) || [];
    var best = null;
    runs.forEach(function (r) { if (!best || r.length > best.length) best = r; });
    return best && best.length >= 3 ? best : null;
  }

  /* ---------- Aho–Corasick (one pass finds every token) ---------- */

  function buildAutomaton(items) {
    /* items: [{ token, ref }] — ref is carried through to the output. */
    var nodes = [{ next: new Map(), fail: 0, out: [] }];
    items.forEach(function (item) {
      var node = 0;
      for (var i = 0; i < item.token.length; i++) {
        var ch = item.token[i];
        if (!nodes[node].next.has(ch)) {
          nodes[node].next.set(ch, nodes.length);
          nodes.push({ next: new Map(), fail: 0, out: [] });
        }
        node = nodes[node].next.get(ch);
      }
      nodes[node].out.push(item.ref);
    });
    /* Failure links, breadth-first. */
    var queue = [];
    nodes[0].next.forEach(function (child) { nodes[child].fail = 0; queue.push(child); });
    while (queue.length > 0) {
      var v = queue.shift();
      nodes[v].next.forEach(function (child, ch) {
        var f = nodes[v].fail;
        while (f !== 0 && !nodes[f].next.has(ch)) f = nodes[f].fail;
        nodes[child].fail = nodes[f].next.has(ch) && nodes[f].next.get(ch) !== child
          ? nodes[f].next.get(ch) : 0;
        nodes[child].out = nodes[child].out.concat(nodes[nodes[child].fail].out);
        queue.push(child);
      });
    }
    return nodes;
  }

  function scanAutomaton(nodes, text, visit) {
    var node = 0;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      while (node !== 0 && !nodes[node].next.has(ch)) node = nodes[node].fail;
      node = nodes[node].next.has(ch) ? nodes[node].next.get(ch) : 0;
      var out = nodes[node].out;
      for (var j = 0; j < out.length; j++) visit(out[j]);
    }
  }

  /* ---------- index build (once per dataset) ---------- */

  function weightFor(fp, type) {
    var c = fp.confidence || {};
    return typeof c[type] === 'number' ? c[type] : DEFAULT_CONFIDENCE[type];
  }

  function buildIndex(fingerprints) {
    var fps = Array.isArray(fingerprints) ? fingerprints : [];
    var index = {
      fingerprints: fps,
      byId: new Map(),
      /* signal-type inverted indexes */
      globalIndex: new Map(),   /* global name -> [techIdx] */
      domIndex: new Map(),      /* selector    -> [techIdx] */
      metaIndex: new Map(),     /* meta name (lowercase) -> [{tech, re}] */
      resourceIndex: new Map(), /* 'host:x' | 'file:y' -> [{tech, entry}] */
      scriptPatterns: [],       /* [{tech, pattern, token}] */
      cookiePatterns: [],       /* [{tech, pattern, token}] */
      scriptAutomaton: null,
      cookieAutomaton: null,
      versionRes: new Map(),    /* techIdx -> compiled RegExp */
      stats: null
    };

    function push(map, key, value) {
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(value);
    }

    fps.forEach(function (fp, tech) {
      if (fp && fp.id) index.byId.set(fp.id, tech);
      var sig = (fp && fp.signals) || {};

      (sig.globals || []).forEach(function (g) { push(index.globalIndex, String(g), tech); });
      (sig.dom || []).forEach(function (sel) { push(index.domIndex, String(sel), tech); });

      Object.keys(sig.meta || {}).forEach(function (name) {
        var re = null;
        try { re = new RegExp(sig.meta[name], 'i'); } catch (e) { re = null; }
        if (re) push(index.metaIndex, name.toLowerCase(), { tech: tech, re: re, source: sig.meta[name] });
      });

      (sig.resourceHosts || []).forEach(function (entry) {
        push(index.resourceIndex, resourceEntryKey(String(entry)), { tech: tech, entry: String(entry) });
      });

      (sig.scriptPatterns || []).forEach(function (pat) {
        index.scriptPatterns.push({ tech: tech, pattern: String(pat), token: literalToken(pat) });
      });
      (sig.cookies || []).forEach(function (pat) {
        index.cookiePatterns.push({ tech: tech, pattern: String(pat), token: literalToken(pat) });
      });

      if (fp && fp.version && fp.version.pattern) {
        try { index.versionRes.set(tech, new RegExp(fp.version.pattern)); } catch (e) { /* bad pattern: no version */ }
      }
    });

    function automatonFor(patterns) {
      var items = [];
      patterns.forEach(function (p, i) { if (p.token) items.push({ token: p.token, ref: i }); });
      return buildAutomaton(items);
    }
    index.scriptAutomaton = automatonFor(index.scriptPatterns);
    index.cookieAutomaton = automatonFor(index.cookiePatterns);

    index.stats = {
      techs: fps.length,
      globalKeys: index.globalIndex.size,
      domSelectors: index.domIndex.size,
      metaNames: index.metaIndex.size,
      resourceEntries: index.resourceIndex.size,
      scriptPatterns: index.scriptPatterns.length,
      scriptTokens: index.scriptPatterns.filter(function (p) { return !!p.token; }).length,
      cookiePatterns: index.cookiePatterns.length,
      cookieTokens: index.cookiePatterns.filter(function (p) { return !!p.token; }).length,
      versionPatterns: index.versionRes.size
    };
    return index;
  }

  /* ---------- matching ---------- */

  /*
   * match(ctx, index) — ctx = {
   *   globalsPresent:      [names of window globals that exist],
   *   srcs:                [script src URLs],
   *   resourceUrls:        [resource-log URLs],
   *   meta:                { metaName: content },
   *   cookieNames:         [cookie names visible to the page],
   *   domSelectorsPresent: [CSS selectors known to exist on the page],
   *   globalValues:        { name: value }  (optional — only needed for
   *                        version extraction with version.from 'global')
   * }
   * Returns [{ id, name, category, confidence, evidence: [..], version? }]
   * sorted by confidence (desc), then name. Only techs at >= THRESHOLD,
   * after implies are added and excludes are applied.
   */
  function match(ctx, index) {
    ctx = ctx || {};
    var fps = index.fingerprints;
    var hits = new Map(); /* techIdx -> {score, types:Set, evidence:[], typeEvidence:Map} */

    function addHit(tech, type, evidence) {
      var fp = fps[tech];
      if (!fp) return;
      if (!hits.has(tech)) hits.set(tech, { score: 0, types: new Set(), evidence: [], perType: new Map() });
      var h = hits.get(tech);
      if (!h.types.has(type)) { h.types.add(type); h.score += weightFor(fp, type); }
      var n = h.perType.get(type) || 0;
      if (n < MAX_EVIDENCE_PER_TYPE) { h.perType.set(type, n + 1); h.evidence.push(evidence); }
    }

    /* globals — presence set */
    var globalsPresent = new Set(ctx.globalsPresent || []);
    globalsPresent.forEach(function (g) {
      var techs = index.globalIndex.get(g);
      if (techs) techs.forEach(function (tech) { addHit(tech, 'global', 'global: ' + g); });
    });

    /* DOM selectors — presence set */
    (ctx.domSelectorsPresent || []).forEach(function (sel) {
      var techs = index.domIndex.get(sel);
      if (techs) techs.forEach(function (tech) { addHit(tech, 'dom', 'dom: ' + sel); });
    });

    /* meta — bucketed by name; only present names are tested */
    var meta = ctx.meta || {};
    Object.keys(meta).forEach(function (name) {
      var entries = index.metaIndex.get(name.toLowerCase());
      if (!entries) return;
      entries.forEach(function (e) {
        if (e.re.test(String(meta[name]))) {
          addHit(e.tech, 'meta', 'meta ' + name + ' ~ /' + e.source + '/');
        }
      });
    });

    /* scripts — Aho–Corasick token pre-filter, then exact verification */
    var srcs = ctx.srcs || [];
    var combinedSrc = srcs.join('\n').toLowerCase();
    var candidatePatterns = new Set();
    index.scriptPatterns.forEach(function (p, i) { if (!p.token) candidatePatterns.add(i); });
    scanAutomaton(index.scriptAutomaton, combinedSrc, function (ref) { candidatePatterns.add(ref); });
    candidatePatterns.forEach(function (i) {
      var p = index.scriptPatterns[i];
      for (var s = 0; s < srcs.length; s++) {
        if (srcs[s].indexOf(p.pattern) >= 0) {
          addHit(p.tech, 'script', 'script: ' + p.pattern + ' in ' + srcs[s]);
          break;
        }
      }
    });

    /* cookies — same pre-filter over cookie names */
    var cookieNames = ctx.cookieNames || [];
    var combinedCookies = cookieNames.join('\n').toLowerCase();
    var candidateCookies = new Set();
    index.cookiePatterns.forEach(function (p, i) { if (!p.token) candidateCookies.add(i); });
    scanAutomaton(index.cookieAutomaton, combinedCookies, function (ref) { candidateCookies.add(ref); });
    candidateCookies.forEach(function (i) {
      var p = index.cookiePatterns[i];
      for (var c = 0; c < cookieNames.length; c++) {
        if (cookieNames[c].indexOf(p.pattern) >= 0) {
          addHit(p.tech, 'cookie', 'cookie: ' + cookieNames[c] + ' ~ ' + p.pattern);
          break;
        }
      }
    });

    /* resources — inverted host index; candidates verified in full */
    (ctx.resourceUrls || []).forEach(function (url) {
      var parsed = parseUrl(url);
      if (!parsed.hostname) return;
      var keys = [];
      var parts = parsed.hostname.split('.');
      for (var i = 0; i < parts.length - 1; i++) keys.push('host:' + parts.slice(i).join('.'));
      var base = parsed.pathname.split('/').pop() || '';
      if (base) keys.push('file:' + base.toLowerCase());
      var seen = new Set();
      keys.forEach(function (key) {
        var entries = index.resourceIndex.get(key);
        if (!entries) return;
        entries.forEach(function (e) {
          var dedupe = e.tech + '|' + e.entry;
          if (seen.has(dedupe)) return;
          seen.add(dedupe);
          if (matchResourceEntry(url, e.entry)) {
            addHit(e.tech, 'resource', 'resource: ' + e.entry + ' in ' + url);
          }
        });
      });
    });

    /* threshold */
    var reported = new Map(); /* id -> result */
    hits.forEach(function (h, tech) {
      if (h.score < THRESHOLD) return;
      var fp = fps[tech];
      reported.set(fp.id, {
        id: fp.id, name: fp.name, category: fp.category,
        confidence: Math.min(100, h.score), evidence: h.evidence.slice(),
        _tech: tech
      });
    });

    /* version extraction (reported techs only) */
    reported.forEach(function (r) {
      var fp = fps[r._tech];
      var re = index.versionRes.get(r._tech);
      if (!fp.version || !re) return;
      var group = typeof fp.version.group === 'number' ? fp.version.group : 1;
      var found = null;
      if (fp.version.from === 'script') {
        for (var s = 0; s < srcs.length && !found; s++) {
          var m = String(srcs[s]).match(re);
          if (m && m[group]) found = m[group];
        }
      } else if (fp.version.from === 'global' && ctx.globalValues) {
        var values = Object.keys(ctx.globalValues).map(function (k) { return String(ctx.globalValues[k]); });
        for (var v = 0; v < values.length && !found; v++) {
          var mv = values[v].match(re);
          if (mv && mv[group]) found = mv[group];
        }
      }
      if (found) r.version = found;
    });

    /* implies — a reported tech proves the implied ones (fixpoint queue) */
    var queue = Array.from(reported.keys());
    var guard = 0;
    while (queue.length > 0 && guard++ < fps.length + 1) {
      var curId = queue.shift();
      var curTech = index.byId.get(curId);
      if (curTech === undefined) continue;
      (fps[curTech].implies || []).forEach(function (impId) {
        if (reported.has(impId)) return;
        var impTech = index.byId.get(impId);
        if (impTech === undefined) return;
        var fp = fps[impTech];
        reported.set(impId, {
          id: fp.id, name: fp.name, category: fp.category,
          confidence: 100, evidence: ['implied by ' + curId], _tech: impTech
        });
        queue.push(impId);
      });
    }

    /* excludes — a reported tech drops the techs it excludes */
    var excluded = new Set();
    reported.forEach(function (r) {
      (fps[r._tech].excludes || []).forEach(function (exId) {
        if (exId !== r.id) excluded.add(exId);
      });
    });
    excluded.forEach(function (exId) { reported.delete(exId); });

    var out = Array.from(reported.values()).map(function (r) {
      var clean = { id: r.id, name: r.name, category: r.category, confidence: r.confidence, evidence: r.evidence };
      if (r.version) clean.version = r.version;
      return clean;
    });
    out.sort(function (a, b) {
      if (b.confidence !== a.confidence) return b.confidence - a.confidence;
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    return out;
  }

  function createMatcher(fingerprints) {
    var index = buildIndex(fingerprints);
    return {
      index: index,
      stats: index.stats,
      match: function (ctx) { return match(ctx, index); }
    };
  }

  var api = {
    THRESHOLD: THRESHOLD,
    DEFAULT_CONFIDENCE: DEFAULT_CONFIDENCE,
    parseUrl: parseUrl,
    hostOf: hostOf,
    matchResourceEntry: matchResourceEntry,
    literalToken: literalToken,
    buildIndex: buildIndex,
    match: match,
    createMatcher: createMatcher
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.SyncOpsStack = api;
})(typeof window !== 'undefined' ? window : this);
