/*
 * SyncOps Pixel Auditor — quality layer (v2.1 "Quality & Proof").
 *
 * Pure functions over a detector.js audit result. No DOM, no network, no
 * storage — the popup (and the Node checks) call these and render what
 * comes back. Everything here is derived ONLY from what the browser side
 * genuinely observed: queue parameter objects (audit.eventParams) and the
 * GA4 collection requests the page itself fired (audit.gaRequests).
 * Nothing is inferred about the server side — the things this layer
 * provably cannot see are listed, verbatim, by cantSeeChecklist().
 *
 * House style mirrors signatures.js / detector.js: one IIFE, a
 * SyncOpsQuality global, and module.exports for Node.
 */
(function (global) {
  'use strict';

  /* ---------- small helpers ---------- */

  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function numVal(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'string' && v.trim() !== '') {
      var n = parseFloat(v);
      return isFinite(n) ? n : null;
    }
    return null;
  }
  function strVal(v) {
    if (v === null || v === undefined) return null;
    var s = String(v).trim();
    return s === '' ? null : s;
  }
  /* Event names arrive in three dialects — standard funnel names
   * ('Purchase'), platform raw names ('CompletePayment', 'checkout') and
   * GA4 snake_case ('begin_checkout'). Normalise before comparing. */
  function normEvent(e) {
    return String(e || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  }
  var PURCHASE_EVENTS = { purchase: 1, completepayment: 1, placeanorder: 1, checkout: 1 };
  var ATC_EVENTS = { addtocart: 1 };
  var CHECKOUT_EVENTS = { begincheckout: 1, initiatecheckout: 1, startcheckout: 1 };
  function isPurchase(e) { return !!PURCHASE_EVENTS[normEvent(e)]; }
  function isAtc(e) { return !!ATC_EVENTS[normEvent(e)]; }
  function isCheckoutStart(e) { return !!CHECKOUT_EVENTS[normEvent(e)]; }

  function itemsCount(params) {
    if (!params) return 0;
    if (typeof params.__itemsCount === 'number') return params.__itemsCount;
    if (Array.isArray(params.items)) return params.items.length;
    if (typeof params.items === 'number') return params.items; /* detector stores the count */
    if (Array.isArray(params.contents)) return params.contents.length;
    if (typeof params.contents === 'number') return params.contents;
    if (Array.isArray(params.products)) return params.products.length;
    if (typeof params.products === 'number') return params.products;
    return 0;
  }
  function valueOf(params, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (params && params[keys[i]] !== undefined && params[keys[i]] !== null) {
        return { present: true, value: numVal(params[keys[i]]) };
      }
    }
    return { present: false, value: null };
  }
  function keyOf(sigId, event, code) { return sigId + '|' + normEvent(event) + '|' + code; }
  /* GA4 raw event names -> the standard funnel vocabulary, so a purchase
   * seen in a dataLayer push and the same purchase seen in a g/collect
   * request merge into ONE observation instead of double-reporting. */
  var GA4_EVENT_MAP = {
    page_view: 'PageView', view_item: 'ViewContent', view_item_list: 'ViewContent',
    add_to_cart: 'AddToCart', begin_checkout: 'InitiateCheckout',
    add_payment_info: 'AddPaymentInfo', purchase: 'Purchase',
    generate_lead: 'Lead', sign_up: 'CompleteRegistration', search: 'Search'
  };

  /* ---------- GA4 request parsing ---------- */

  function parseQuery(url) {
    var out = {};
    var q = String(url || '');
    var qi = q.indexOf('?');
    if (qi < 0) return out;
    q = q.slice(qi + 1);
    var hash = q.indexOf('#');
    if (hash >= 0) q = q.slice(0, hash);
    q.split('&').forEach(function (pair) {
      if (!pair) return;
      var eq = pair.indexOf('=');
      var k = eq < 0 ? pair : pair.slice(0, eq);
      var v = eq < 0 ? '' : pair.slice(eq + 1);
      try { k = decodeURIComponent(k.replace(/\+/g, ' ')); } catch (e) { /* keep raw */ }
      try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { /* keep raw */ }
      if (out[k] === undefined) out[k] = v;
    });
    return out;
  }

  /* Turn one g/collect URL into an observation in the same shape as an
   * eventParams entry, so validation merges both sources. GA4 encodes
   * event params as ep.<name> (string) / epn.<name> (numeric); items ride
   * as pr1..prN product parameters. */
  function gaRequestObservation(url) {
    var q = parseQuery(url);
    var en = q.en || '';
    if (!en) return null;
    var params = {};
    var v = (q['epn.value'] !== undefined) ? q['epn.value'] : q['ep.value'];
    if (v !== undefined) params.value = v;
    if (q['ep.currency'] !== undefined) params.currency = q['ep.currency'];
    if (q['ep.transaction_id'] !== undefined) params.transaction_id = q['ep.transaction_id'];
    if (q['ep.event_id'] !== undefined) params.event_id = q['ep.event_id'];
    var items = 0;
    Object.keys(q).forEach(function (k) { if (/^pr\d+$/.test(k)) items++; });
    if (items > 0) params.__itemsCount = items;
    else if (q['ep.items'] !== undefined) params.__itemsCount = 1;
    return { sigId: 'google', event: GA4_EVENT_MAP[en] || en, params: params, viaRequest: true };
  }

  function allObservations(audit) {
    var out = [];
    (audit && audit.eventParams || []).forEach(function (e) {
      if (e && e.params) out.push({ sigId: e.sigId, event: e.event, params: e.params, viaRequest: false });
    });
    (audit && audit.gaRequests || []).forEach(function (u) {
      var o = gaRequestObservation(u);
      if (o) out.push(o);
    });
    return out;
  }

  /* ---------- 1. payload validation ---------- */

  /*
   * Per-platform purchase field requirements. Deliberately conservative:
   * a platform only appears here when its parameter shape genuinely
   * exposes these fields in the browser. Pinterest's documented checkout
   * shape carries value but no currency, so currency is not required of
   * it; Snapchat's purchase value is called `price`.
   */
  var PURCHASE_RULES = {
    meta:      { valueKeys: ['value'], currencyKeys: ['currency'], requireCurrency: true },
    tiktok:    { valueKeys: ['value'], currencyKeys: ['currency'], requireCurrency: true },
    pinterest: { valueKeys: ['value'], currencyKeys: ['currency'], requireCurrency: false },
    snapchat:  { valueKeys: ['price', 'value'], currencyKeys: ['currency'], requireCurrency: true },
    reddit:    { valueKeys: ['value'], currencyKeys: ['currency'], requireCurrency: true }
  };
  var PLATFORM_NAMES = {
    google: 'GA4', meta: 'Meta', tiktok: 'TikTok', pinterest: 'Pinterest',
    snapchat: 'Snapchat', reddit: 'Reddit'
  };
  function pname(id) { return PLATFORM_NAMES[id] || id; }

  function validatePayloads(audit) {
    var issues = [];
    var seen = {};
    function add(sigId, event, severity, code, message) {
      var k = keyOf(sigId, event, code);
      if (seen[k]) return;
      seen[k] = true;
      issues.push({ sigId: sigId, event: event, severity: severity, code: code, message: message });
    }
    function checkValueCurrency(sigId, event, params, rule) {
      var v = valueOf(params, rule.valueKeys);
      if (!v.present || v.value === null) {
        add(sigId, event, 'error', 'MISSING_VALUE',
          pname(sigId) + ' ' + event + ' fired without a value — the platform records this conversion at 0 revenue.');
      } else if (!(v.value > 0)) {
        add(sigId, event, 'error', 'ZERO_VALUE',
          pname(sigId) + ' ' + event + ' fired with value ' + v.value + ' — the platform records this conversion at 0 revenue.');
      }
      if (rule.requireCurrency &&
          !rule.currencyKeys.some(function (k) { return strVal(params[k]); })) {
        add(sigId, event, 'error', 'MISSING_CURRENCY',
          pname(sigId) + ' ' + event + ' fired without a currency — revenue cannot be attributed or compared across markets.');
      }
    }

    allObservations(audit).forEach(function (o) {
      var params = o.params || {};
      if (o.sigId === 'google') {
        if (isPurchase(o.event)) {
          checkValueCurrency('google', o.event, params,
            { valueKeys: ['value'], currencyKeys: ['currency'], requireCurrency: true });
          if (!strVal(params.transaction_id)) {
            add('google', o.event, 'error', 'MISSING_TXN',
              'GA4 ' + o.event + ' fired without a transaction_id — the order cannot be deduplicated or matched back to the store.');
          }
          if (itemsCount(params) <= 0) {
            add('google', o.event, 'error', 'MISSING_ITEMS',
              'GA4 ' + o.event + ' fired with no items — GA4 records the revenue but no product data, and item reports stay empty.');
          }
        } else if (isAtc(o.event) || isCheckoutStart(o.event)) {
          var v = valueOf(params, ['value']);
          if (!v.present || v.value === null) {
            add('google', o.event, 'warn', 'MISSING_VALUE',
              'GA4 ' + o.event + ' fired without a value — cart/checkout value reporting will be incomplete.');
          }
          if (itemsCount(params) <= 0) {
            add('google', o.event, 'warn', 'MISSING_ITEMS',
              'GA4 ' + o.event + ' fired with no items — product-level funnel reports will be incomplete.');
          }
        }
        return;
      }
      var rule = PURCHASE_RULES[o.sigId];
      if (rule && isPurchase(o.event)) checkValueCurrency(o.sigId, o.event, params, rule);
      /* Any other platform/event: no rule we can defend — emit nothing. */
    });
    return issues;
  }

  /* ---------- 2. Consent Mode decoding ---------- */

  /*
   * gcs — Google Consent Status, carried on GA requests:
   *   "G1" + <ad_storage> + <analytics_storage>, each '1' = granted,
   *   '0' = denied. (Consent Mode v1 parameters; still sent under v2.)
   *
   * gcd — Google Consent (v2), e.g. "11p1p1p1p5":
   *   the leading "11" is the format marker; then one <letter><digit>
   *   pair per consent type, in the fixed order ad_storage,
   *   analytics_storage, ad_user_data, ad_personalization. The LETTER is
   *   the state: 't' = granted, 'p' = denied, 'n' = not set. The digit is
   *   a source marker recording how that state was set (default command,
   *   update command, …); the granted/denied decode reads letters only.
   */
  var CONSENT_TYPES = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
  function decodeGcs(gcs) {
    var m = /^G1(.)(.)/.exec(String(gcs || ''));
    if (!m) return null;
    function st(c) { return c === '1' ? 'granted' : (c === '0' ? 'denied' : 'unset'); }
    return { ad_storage: st(m[1]), analytics_storage: st(m[2]) };
  }
  function decodeGcd(gcd) {
    var s = String(gcd || '');
    if (!/^11/.test(s)) return null;
    var rest = s.slice(2);
    var pairs = rest.match(/[a-z][0-9a-z]?/gi) || [];
    if (pairs.length === 0) return null;
    var out = {};
    CONSENT_TYPES.forEach(function (type, i) {
      var letter = pairs[i] ? pairs[i].charAt(0).toLowerCase() : null;
      out[type] = letter === 't' ? 'granted' : (letter === 'p' ? 'denied' : 'unset');
    });
    return out;
  }

  function decodeConsent(audit) {
    var gcs = null, gcd = null;
    (audit && audit.gaRequests || []).forEach(function (u) {
      var q = parseQuery(u);
      if (gcs === null && q.gcs) gcs = q.gcs;
      if (gcd === null && q.gcd) gcd = q.gcd;
    });
    var states = {};
    CONSENT_TYPES.forEach(function (t) { states[t] = 'unset'; });
    var notes = [];
    var fromGcs = gcs ? decodeGcs(gcs) : null;
    var fromGcd = gcd ? decodeGcd(gcd) : null;
    if (!fromGcs && !fromGcd) {
      notes.push('No Consent Mode signals seen on this page load');
      return {
        present: false, states: states,
        raw: { gcs: gcs, gcd: gcd }, notes: notes, firedWhileDenied: []
      };
    }
    if (fromGcd) {
      CONSENT_TYPES.forEach(function (t) { states[t] = fromGcd[t]; });
      if (fromGcs) {
        ['ad_storage', 'analytics_storage'].forEach(function (t) {
          if (fromGcs[t] !== 'unset' && fromGcs[t] !== fromGcd[t]) {
            notes.push('gcs and gcd disagree on ' + t + ' — the gcd (Consent Mode v2) value is shown.');
          }
        });
      }
    } else if (fromGcs) {
      states.ad_storage = fromGcs.ad_storage;
      states.analytics_storage = fromGcs.analytics_storage;
      notes.push('Only gcs (v1) consent signals seen — ad_user_data and ad_personalization are not encoded in gcs.');
    }

    var firedWhileDenied = [];
    if (states.ad_storage === 'denied') {
      var adTags = (audit && audit.tags || []).filter(function (t) {
        return t && t.found && t.category === 'Ad platform';
      });
      if (adTags.length === 0 && audit && audit.channels) {
        adTags = audit.channels.filter(function (c) { return c && c.found; })
          .map(function (c) { return { id: c.key, name: c.name }; });
      }
      firedWhileDenied = adTags.map(function (t) { return t.id; });
      if (firedWhileDenied.length > 0) {
        var names = adTags.map(function (t) { return t.name || t.id; }).join(', ');
        notes.push(names + ' fired with ad_storage denied — verify these are cookieless pings, not storage fires');
      }
    }
    return {
      present: true, states: states,
      raw: { gcs: gcs, gcd: gcd }, notes: notes, firedWhileDenied: firedWhileDenied
    };
  }

  /* ---------- 3. dedup readiness ---------- */

  function dedupReadiness(audit) {
    var byKey = {};
    var order = [];
    allObservations(audit).forEach(function (o) {
      if (!isPurchase(o.event)) return;
      var params = o.params || {};
      var has = !!(strVal(params.event_id) || strVal(params.eventID) || strVal(params.eventId));
      var k = o.sigId + '|' + o.event;
      if (!byKey[k]) { byKey[k] = { sigId: o.sigId, event: o.event, hasEventId: false }; order.push(k); }
      if (has) byKey[k].hasEventId = true;
    });
    return order.map(function (k) { return byKey[k]; });
  }

  /* ---------- 4. health score (published rubric) ---------- */

  var RUBRIC = [
    { rule: 'Payload error — a purchase event missing (or zeroing) a required field: value, currency, transaction_id or items', points: -8, max: 32 },
    { rule: 'Payload warning — a cart/checkout event missing value or items', points: -3, max: 12 },
    { rule: 'Duplicate install — the same pixel ID initialised more than once on one channel', points: -10, max: 20 },
    { rule: 'No Consent Mode signals on a page that runs ad or analytics tags', points: -10, max: 10 },
    { rule: 'Ad tags fired while ad_storage decoded as denied', points: -5, max: 5 },
    { rule: 'An installed ad platform observed zero events during this visit', points: -5, max: 15 },
    { rule: 'More than three unidentified third-party script hosts', points: -4, max: 4 }
  ];

  function gradeFor(score) {
    if (score >= 85) return 'Strong';
    if (score >= 65) return 'Fair';
    if (score >= 40) return 'At risk';
    return 'Critical';
  }

  function healthScore(audit, issues) {
    issues = issues || [];
    var breakdown = [];
    function apply(idx, count, note) {
      if (count <= 0) return 0;
      var r = RUBRIC[idx];
      var pts = Math.max(r.points * count, -r.max); /* points are negative */
      breakdown.push({ label: r.rule, points: pts, max: r.max, note: note });
      return -pts;
    }
    var total = 0;
    var errors = issues.filter(function (i) { return i.severity === 'error'; }).length;
    var warns = issues.filter(function (i) { return i.severity === 'warn'; }).length;
    total += apply(0, errors, errors + ' payload error(s) × −8 (cap −32)');
    total += apply(1, warns, warns + ' payload warning(s) × −3 (cap −12)');

    var tags = (audit && audit.tags) || [];
    var dupCount = 0;
    tags.forEach(function (t) {
      if (t && (t.warnings || []).some(function (w) { return /installed twice/i.test(w); })) dupCount++;
    });
    if (dupCount === 0 && audit && audit.channels) {
      audit.channels.forEach(function (c) {
        if (c && (c.warnings || []).some(function (w) { return /installed twice/i.test(w); })) dupCount++;
      });
    }
    total += apply(2, dupCount, dupCount + ' channel(s) with a duplicated pixel install × −10 (cap −20)');

    var consent = decodeConsent(audit || {});
    var hasAdOrAnalytics = tags.some(function (t) {
      return t && t.found && (t.category === 'Ad platform' || t.category === 'Analytics');
    });
    if (!hasAdOrAnalytics && audit && audit.channels) {
      hasAdOrAnalytics = (audit.channels || []).some(function (c) { return c && c.found; });
    }
    if (!consent.present && hasAdOrAnalytics) {
      total += apply(3, 1, 'No gcs/gcd parameters on any GA request, while ad/analytics tags are installed');
    }
    if (consent.firedWhileDenied.length > 0) {
      total += apply(4, 1, consent.firedWhileDenied.length + ' ad platform(s) fired with ad_storage denied');
    }
    var silent = 0;
    tags.forEach(function (t) {
      if (t && t.found && t.category === 'Ad platform' && t.eventCapable && (t.events || []).length === 0) silent++;
    });
    total += apply(5, silent, silent + ' installed ad platform(s) with zero observed events × −5 (cap −15)');
    var unid = (audit && audit.unidentified || []).length;
    if (unid > 3) total += apply(6, 1, unid + ' unidentified third-party script hosts');

    var score = Math.max(0, 100 - total);
    return { score: score, grade: gradeFor(score), breakdown: breakdown };
  }

  /* ---------- 5. what this audit cannot see ---------- */

  function cantSeeChecklist() {
    return [
      { item: 'Server-side (Conversions API) event receipt',
        why: 'Whether Meta/TikTok/Google actually received and processed the events your server sent is only visible in the platform and on the server — never from a browser.',
        service: 'Deep Test' },
      { item: 'Browser ↔ server deduplication outcome',
        why: 'This audit can check a browser event carries an event_id; whether the platform merged it with its server twin instead of counting the sale twice happens on the platform side.',
        service: 'Deep Test' },
      { item: 'Event match quality (EMQ)',
        why: 'How well your server events match real people depends on the hashed identifiers your server sends — none of that crosses the browser.',
        service: 'Deep Test' },
      { item: 'Server-side GTM container health',
        why: 'A server container runs on your own domain/cloud; its tags, triggers and failures never appear in a page audit.',
        service: 'Deep Test' },
      { item: 'GA4 ↔ store revenue reconciliation',
        why: 'Proving GA4 revenue equals the store\'s real orders needs the store\'s order records next to GA4\'s — a browser sees neither ledger.',
        service: 'Deep Test' },
      { item: 'Cross-device attribution',
        why: 'Journeys that start on a phone and end on a laptop are stitched together inside the ad platforms, not in any single browser.',
        service: 'Deep Test' }
    ];
  }

  /* ---------- 6. before / after diff ---------- */

  function foundTagIds(audit) {
    var ids = {};
    ((audit && audit.tags) || []).forEach(function (t) { if (t && t.found) ids[t.id] = true; });
    if (Object.keys(ids).length === 0 && audit && audit.channels) {
      audit.channels.forEach(function (c) { if (c && c.found) ids[c.key] = true; });
    }
    return ids;
  }
  function eventKeys(audit) {
    var keys = {};
    ((audit && audit.tags) || []).forEach(function (t) {
      if (!t || !t.found) return;
      (t.events || []).forEach(function (e) { keys[t.id + ':' + e] = true; });
    });
    if (Object.keys(keys).length === 0 && audit && audit.channels) {
      audit.channels.forEach(function (c) {
        if (!c || !c.found) return;
        (c.events || []).forEach(function (e) { keys[c.key + ':' + e] = true; });
      });
    }
    return keys;
  }
  function issueKey(i) { return keyOf(i.sigId, i.event, i.code); }

  function diffAudits(oldAudit, newAudit, oldIssues, newIssues) {
    oldIssues = oldIssues || [];
    newIssues = newIssues || [];
    var oldTags = foundTagIds(oldAudit || {}), newTags = foundTagIds(newAudit || {});
    var oldEv = eventKeys(oldAudit || {}), newEv = eventKeys(newAudit || {});
    function added(a, b) { return Object.keys(b).filter(function (k) { return !a[k]; }).sort(); }
    function removed(a, b) { return Object.keys(a).filter(function (k) { return !b[k]; }).sort(); }
    var oldIssueKeys = {}, newIssueKeys = {};
    oldIssues.forEach(function (i) { oldIssueKeys[issueKey(i)] = true; });
    newIssues.forEach(function (i) { newIssueKeys[issueKey(i)] = true; });
    return {
      addedTags: added(oldTags, newTags),
      removedTags: removed(oldTags, newTags),
      addedEvents: added(oldEv, newEv),
      removedEvents: removed(oldEv, newEv),
      scoreDelta: healthScore(newAudit || {}, newIssues).score - healthScore(oldAudit || {}, oldIssues).score,
      fixedIssues: oldIssues.filter(function (i) { return !newIssueKeys[issueKey(i)]; }),
      newIssues: newIssues.filter(function (i) { return !oldIssueKeys[issueKey(i)]; })
    };
  }

  /* ---------- 7. exporters ---------- */

  function csvCell(v) {
    var s = (v === null || v === undefined) ? '' : String(v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function csvRow(cells) { return cells.map(csvCell).join(','); }

  function toCSV(audit, issues, score) {
    audit = audit || {};
    issues = issues || [];
    var lines = [];
    lines.push('SyncOps Pixel Auditor — audit export');
    lines.push(csvRow(['Host', audit.host || '']));
    lines.push(csvRow(['URL', audit.url || '']));
    lines.push(csvRow(['Audited at', audit.auditedAt || '']));
    if (score) {
      lines.push(csvRow(['Health score', score.score]));
      lines.push(csvRow(['Grade', score.grade]));
    }
    lines.push('');
    lines.push('Tags');
    lines.push(csvRow(['Tag', 'Category', 'Found', 'IDs', 'Events', 'Warnings']));
    ((audit.tags) || []).forEach(function (t) {
      lines.push(csvRow([
        t.name || t.id, t.category || '', t.found ? 'yes' : 'no',
        (t.ids || []).join('; '), (t.events || []).join('; '),
        (t.warnings || []).join(' ')
      ]));
    });
    lines.push('');
    lines.push('Events');
    lines.push(csvRow(['Platform', 'Event']));
    ((audit.tags) || []).forEach(function (t) {
      if (!t.found) return;
      (t.events || []).forEach(function (e) { lines.push(csvRow([t.name || t.id, e])); });
    });
    lines.push('');
    lines.push('Issues');
    lines.push(csvRow(['Severity', 'Platform', 'Event', 'Code', 'Message']));
    issues.forEach(function (i) {
      lines.push(csvRow([i.severity, pname(i.sigId), i.event, i.code, i.message]));
    });
    if ((audit.unidentified || []).length > 0) {
      lines.push('');
      lines.push('Unidentified third-party script hosts');
      audit.unidentified.forEach(function (h) { lines.push(csvRow([h])); });
    }
    return lines.join('\n') + '\n';
  }

  function toJSON(audit, issues, score, consent, dedup) {
    audit = audit || {};
    var out = {
      tool: 'SyncOps Pixel Auditor',
      exportVersion: '2.1',
      host: audit.host || '',
      url: audit.url || '',
      auditedAt: audit.auditedAt || '',
      healthScore: score || null,
      coverage: audit.tagCoverage || audit.coverage || null,
      tags: ((audit.tags) || []).map(function (t) {
        return {
          id: t.id, name: t.name, category: t.category, found: !!t.found,
          ids: t.ids || [], events: t.events || [], warnings: t.warnings || []
        };
      }),
      issues: issues || [],
      consent: consent || null,
      dedupReadiness: dedup || [],
      unidentified: audit.unidentified || [],
      cantSee: cantSeeChecklist(),
      limitations: audit.limitations || []
    };
    return JSON.stringify(out, null, 2);
  }

  var api = {
    validatePayloads: validatePayloads,
    decodeConsent: decodeConsent,
    dedupReadiness: dedupReadiness,
    healthScore: healthScore,
    RUBRIC: RUBRIC,
    cantSeeChecklist: cantSeeChecklist,
    diffAudits: diffAudits,
    toCSV: toCSV,
    toJSON: toJSON
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.SyncOpsQuality = api;
})(typeof window !== 'undefined' ? window : this);
