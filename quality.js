/*
 * Pixel Lens by SyncOps — quality layer (v2.1 "Quality & Proof").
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

  /* A value replaced by stripParamsForStore (section 19) is a string of
   * the form '<...>' — '<value>' for a scalar, '<N items>' for an array.
   * Validators treat a descriptor as "was present when audited, value not
   * stored": presence checks pass, value checks are skipped, never
   * failed. This is what lets a saved (stripped) audit be re-rendered
   * and re-validated without inventing missing-field errors. */
  function isStrippedValue(v) {
    return typeof v === 'string' && /^<[^>]*>$/.test(v);
  }
  function strippedItemsCount(v) {
    if (typeof v !== 'string') return null;
    var m = /^<(\d+) items?>$/.exec(v);
    return m ? parseInt(m[1], 10) : null;
  }
  function itemsCount(params) {
    if (!params) return 0;
    if (typeof params.__itemsCount === 'number') return params.__itemsCount;
    if (Array.isArray(params.items)) return params.items.length;
    if (typeof params.items === 'number') return params.items; /* detector stores the count */
    var sc = strippedItemsCount(params.items);
    if (sc !== null) return sc;
    if (Array.isArray(params.contents)) return params.contents.length;
    if (typeof params.contents === 'number') return params.contents;
    sc = strippedItemsCount(params.contents);
    if (sc !== null) return sc;
    if (Array.isArray(params.products)) return params.products.length;
    if (typeof params.products === 'number') return params.products;
    sc = strippedItemsCount(params.products);
    if (sc !== null) return sc;
    return 0;
  }
  /* The raw stored value behind the first of `keys` that is present —
   * valueOf() above already answers presence + numeric value; this one
   * exists so callers can spot a stripped descriptor. */
  function firstRaw(params, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (params && params[keys[i]] !== undefined && params[keys[i]] !== null) return params[keys[i]];
    }
    return undefined;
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

  /*
   * purchaseEventsObserved(audit) — how many purchase / add-to-cart /
   * begin-checkout observations this audit actually saw, across both
   * sources. The payload section judges exactly these events, so the
   * "payloads look complete" line may only ever be shown when this
   * count is >= 1: zero observed purchases means nothing was
   * validated, not that everything is fine.
   */
  function purchaseEventsObserved(audit) {
    var count = 0;
    allObservations(audit).forEach(function (o) {
      if (isPurchase(o.event) || isAtc(o.event) || isCheckoutStart(o.event)) count++;
    });
    return count;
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
      /* A stripped descriptor means the value WAS there when the live
       * page was audited — it is simply not kept in a stored copy. Skip
       * both value verdicts rather than fail a value we cannot see. */
      var valueStripped = isStrippedValue(firstRaw(params, rule.valueKeys));
      if (valueStripped) {
        /* presence proven, amount unknown — nothing to judge */
      } else if (!v.present || v.value === null) {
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
          if (!isStrippedValue(firstRaw(params, ['value'])) && (!v.present || v.value === null)) {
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
   *   '0' = denied, '-' = not required (no consent law applies to this
   *   visitor, e.g. US traffic). Case-insensitive: lowercase "g1…" is
   *   the same signal. (Consent Mode v1 parameters; still sent under v2.)
   *
   * gcd — Google Consent (v2), e.g. "11p1p1p1p5" or "13r1r1r1r5":
   *   the leading "11" (2023-era) or "13" (2026 traffic) is the format
   *   marker; then one <letter><digit> pair per consent type, in the
   *   fixed order ad_storage, analytics_storage, ad_user_data,
   *   ad_personalization. The LETTER is the state; the digit is a
   *   source marker recording how that state was set (default command,
   *   update command, …); the granted/denied decode reads letters only.
   *   Letters seen in the wild (Google extended the set after v2
   *   shipped — earlier decoders knew only t/p):
   *     granted: t, v, r, n      denied: p, q, u, m      unset: l
   *   Anything else decodes to unset rather than inventing a verdict.
   */
  var CONSENT_TYPES = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
  function decodeGcs(gcs) {
    var m = /^g1(.)(.)/i.exec(String(gcs || ''));
    if (!m) return null;
    function st(c) {
      if (c === '1') return 'granted';
      if (c === '0') return 'denied';
      if (c === '-') return 'not required';
      return 'unset';
    }
    return { ad_storage: st(m[1]), analytics_storage: st(m[2]) };
  }
  function decodeGcd(gcd) {
    var s = String(gcd || '');
    if (!/^1[13]/.test(s)) return null;
    var rest = s.slice(2);
    var pairs = rest.match(/[a-z][0-9a-z]?/gi) || [];
    if (pairs.length === 0) return null;
    var out = {};
    CONSENT_TYPES.forEach(function (type, i) {
      var letter = pairs[i] ? pairs[i].charAt(0).toLowerCase() : null;
      out[type] = (letter === 't' || letter === 'v' || letter === 'r' || letter === 'n') ? 'granted'
        : ((letter === 'p' || letter === 'q' || letter === 'u' || letter === 'm') ? 'denied' : 'unset');
    });
    return out;
  }

  function decodeConsent(audit) {
    /* Last request wins: consent can change mid-visit (default denied,
     * then the visitor accepts), so the decode must read the LATEST
     * gcs/gcd, not the first. When the first and last differ, the
     * change is flagged — a grant-after-deny that read as denied
     * was the pre-fix behaviour. */
    var gcs = null, gcd = null, firstGcs = null, firstGcd = null;
    (audit && audit.gaRequests || []).forEach(function (u) {
      var q = parseQuery(u);
      if (q.gcs) { if (firstGcs === null) firstGcs = q.gcs; gcs = q.gcs; }
      if (q.gcd) { if (firstGcd === null) firstGcd = q.gcd; gcd = q.gcd; }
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
    if (firstGcs !== null && firstGcs !== gcs) {
      notes.push('Consent signals changed during this page load — the latest values are shown (first gcs ' + firstGcs + ', latest ' + gcs + ').');
    }
    if (firstGcd !== null && firstGcd !== gcd) {
      notes.push('Consent signals changed during this page load — the latest values are shown (first gcd ' + firstGcd + ', latest ' + gcd + ').');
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
      /* v3.1.1 fairness: a tag blockedTags() proves never ran (loader in
       * the page, no global, no network, no IDs, no events) cannot have
       * "fired" — exclude it here so the consent verdict and the
       * blocked verdict never contradict each other. blockedTags is a
       * hoisted function declaration (section 17), safe to call. */
      var blockedIds = {};
      blockedTags(audit || {}).forEach(function (b) { blockedIds[b.sigId] = true; });
      var adTags = (audit && audit.tags || []).filter(function (t) {
        if (!t || !t.found || t.category !== 'Ad platform' || blockedIds[t.id]) return false;
        /* A stub-held tag (consent holding the library — global and/or
         * queued ID present, no network, no events) never fired
         * anything this visit. Only an observed firing counts as
         * "fired while denied": a tag with network===false and zero
         * events is excluded even when blockedTags() does not catch
         * it (blockedTags requires an empty ID list, and a stub
         * legitimately carries its queued ID). */
        var sig = t.signals || {};
        if (sig.network === false && (t.events || []).length === 0) return false;
        return true;
      });
      if (adTags.length === 0 && audit && audit.channels) {
        adTags = audit.channels.filter(function (c) { return c && c.found && !blockedIds[c.key]; })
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
    { rule: 'No Consent Mode signals on a page that runs Google tags (GA4 / Google Ads, or a Google Tag Manager container) — Consent Mode is a Google mechanism, so pages with no Google tags are never deducted for it', points: -10, max: 10 },
    { rule: 'Ad tags fired while ad_storage decoded as denied', points: -5, max: 5 },
    { rule: 'An installed ad platform observed zero events during this visit — a tag proven blocked (loader present, tag never ran) is not counted, and the rule does not apply on a Shopify checkout sandbox page, where events are unobservable', points: -5, max: 15 },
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
    /* v3.1.1 fairness: the no-signals deduction is scoped to Google.
     * Consent Mode signals (gcs/gcd) only ever ride Google requests, so
     * a page with no Google-family presence — the combined GA4 / Google
     * Ads signature found, or a GTM container on the page — has no
     * Consent Mode signal it could have sent, and is not deducted. A
     * Meta/TikTok-only store with a perfect non-Google consent setup
     * keeps its points. */
    var hasGoogle = tags.some(function (t) {
      return t && t.found && t.id === 'google';
    });
    if (!hasGoogle && audit && audit.channels) {
      hasGoogle = (audit.channels || []).some(function (c) {
        return c && c.found && c.key === 'google';
      });
    }
    if (!hasGoogle && audit && audit.gtm &&
        Array.isArray(audit.gtm.containers) && audit.gtm.containers.length > 0) {
      hasGoogle = true;
    }
    if (!consent.present && hasGoogle) {
      total += apply(3, 1, 'No gcs/gcd parameters on any GA request, while Google tags are installed');
    }
    if (consent.firedWhileDenied.length > 0) {
      total += apply(4, 1, consent.firedWhileDenied.length + ' ad platform(s) fired with ad_storage denied');
    }
    var silent = 0;
    /* v3.3.0 fairness: a tag blockedTags() proves never ran (loader in
     * the page, no global, no network, no IDs, no events) observed zero
     * events because it never ran — counting it "silent" contradicts
     * the blocked verdict. And on a Shopify checkout sandbox page no
     * ad platform's events are observable at all, so the silent rule
     * cannot judge anything there and is skipped outright.
     * checkoutSandbox is a hoisted function declaration (section 11),
     * safe to call. */
    var sandboxBlockedIds = {};
    blockedTags(audit || {}).forEach(function (b) { sandboxBlockedIds[b.sigId] = true; });
    var isSandboxPage = false;
    try { isSandboxPage = !!checkoutSandbox(audit || {}).sandbox; } catch (e) { isSandboxPage = false; }
    if (!isSandboxPage) {
      tags.forEach(function (t) {
        if (t && t.found && t.category === 'Ad platform' && t.eventCapable &&
            (t.events || []).length === 0 && !sandboxBlockedIds[t.id]) silent++;
      });
    }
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
    lines.push('Pixel Lens by SyncOps — audit export');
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
      tool: 'Pixel Lens by SyncOps',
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

  /* =====================================================================
   * v3 Wave 2 additions. Every function is pure and defensive: a malformed
   * or partial audit yields empty/null results, never a throw — the UI
   * renders what exists and hides what does not.
   * ===================================================================== */

  function safeArr(v) { return Array.isArray(v) ? v : []; }
  function hostOfUrl(u) {
    var m = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]+)/i.exec(String(u || ''));
    return m ? m[1].toLowerCase() : '';
  }
  /* Every URL this audit saw: loader scripts + resource log + GA hits. */
  function allUrls(audit) {
    var out = [];
    var ctx = (audit && audit.stackCtx) || {};
    safeArr(ctx.srcs).forEach(function (u) { out.push(String(u)); });
    safeArr(ctx.resourceUrls).forEach(function (u) { out.push(String(u)); });
    safeArr(audit && audit.gaRequests).forEach(function (u) { out.push(String(u)); });
    return out;
  }
  /* SigIds that fired in an audit — accepts the detector shape (tags with
   * found) and a plain `hits` array (ids, or objects carrying sigId/id). */
  function firedSigIds(audit) {
    var ids = {};
    safeArr(audit && audit.hits).forEach(function (h) {
      if (typeof h === 'string') ids[h] = true;
      else if (h && (h.sigId || h.id)) ids[h.sigId || h.id] = true;
    });
    if (Object.keys(ids).length === 0) {
      safeArr(audit && audit.tags).forEach(function (t) {
        if (t && t.found && t.id) ids[t.id] = true;
      });
    }
    if (Object.keys(ids).length === 0) {
      safeArr(audit && audit.channels).forEach(function (c) {
        if (c && c.found && c.key) ids[c.key] = true;
      });
    }
    return ids;
  }
  function tagById(audit, sigId) {
    var found = null;
    safeArr(audit && audit.tags).forEach(function (t) { if (t && t.id === sigId) found = t; });
    return found;
  }

  /* ---------- 8. cross-page ID consistency (Funnel Walk) ---------- */

  function idConsistency(steps) {
    var perSig = {}; /* sigId -> { label: [ids] } */
    safeArr(steps).forEach(function (step) {
      if (!step || !step.audit) return;
      var label = String(step.label || step.audit.host || 'step');
      safeArr(step.audit.tags).forEach(function (t) {
        if (!t || !t.found || !t.id) return;
        var ids = safeArr(t.ids).map(String);
        if (ids.length === 0) return;
        if (!perSig[t.id]) perSig[t.id] = {};
        perSig[t.id][label] = ids;
      });
    });
    var out = [];
    Object.keys(perSig).forEach(function (sigId) {
      var perStep = perSig[sigId];
      var labels = Object.keys(perStep);
      if (labels.length < 2) return; /* only sigIds seen in 2+ steps */
      var union = {};
      labels.forEach(function (l) { perStep[l].forEach(function (id) { union[id] = true; }); });
      var first = perStep[labels[0]].slice().sort().join('|');
      var identical = labels.every(function (l) {
        return perStep[l].slice().sort().join('|') === first;
      });
      out.push({
        sigId: sigId,
        perStep: perStep,
        consistent: Object.keys(union).length === 1 || identical
      });
    });
    return out;
  }

  /* ---------- 9. reject-all consent test diff ---------- */

  function consentTestDiff(before, after) {
    var b = firedSigIds(before || {});
    var a = firedSigIds(after || {});
    function keys(o) { return Object.keys(o).sort(); }
    return {
      keptFiring: keys(b).filter(function (id) { return a[id]; }),
      stoppedFiring: keys(b).filter(function (id) { return !a[id]; }),
      newAfterReject: keys(a).filter(function (id) { return !b[id]; })
    };
  }

  /* ---------- 10. duplicate-source explainer ---------- */

  function duplicateExplainers(audit) {
    audit = audit || {};
    var entries = [];
    if (Array.isArray(audit.duplicates) && audit.duplicates.length > 0) {
      audit.duplicates.forEach(function (d) {
        if (typeof d === 'string') entries.push({ sigId: d });
        else if (d && (d.sigId || d.id)) entries.push({ sigId: d.sigId || d.id });
      });
    } else {
      /* Derive from the detector's tag view: an "installed twice" warning,
       * or more than one distinct ID on one channel. */
      safeArr(audit.tags).forEach(function (t) {
        if (!t || !t.found || !t.id) return;
        var twice = safeArr(t.warnings).some(function (w) { return /installed twice/i.test(String(w)); });
        if (twice || safeArr(t.ids).length > 1) entries.push({ sigId: t.id });
      });
    }
    var urls = allUrls(audit);
    var gtmLoading = urls.some(function (u) {
      return u.indexOf('googletagmanager') >= 0 || u.indexOf('gtm.js') >= 0;
    });
    var shopifyCtx = !!((audit.stackCtx && safeArr(audit.stackCtx.globalsPresent)
      .indexOf('Shopify') >= 0));
    return entries.map(function (e) {
      var likely = [];
      var tag = tagById(audit, e.sigId);
      if (gtmLoading) {
        likely.push('One copy likely arrives via Google Tag Manager — GTM is loading on this page, and a tag inside the container fires alongside any direct install.');
      }
      if (tag && tag.signals && tag.signals.script) {
        likely.push('A direct install is also present — theme/app + GTM is the classic double-install.');
      }
      if (shopifyCtx) {
        likely.push('On Shopify, check theme code vs installed apps vs Web Pixels — the same pixel is often added by more than one of them.');
      }
      if (likely.length === 0) {
        likely.push('Likely sources: the tag was pasted into the theme more than once, or an app and a manual install are both active.');
      }
      return { sigId: e.sigId, likely: likely };
    });
  }

  /* ---------- 11. Shopify checkout-era check ---------- */

  var SHOPIFY_DEADLINE_NOTE = 'Shopify retired checkout.liquid additional scripts; non-Plus stores auto-upgrade by 26 Aug 2026 — if this store is not on Plus, confirm its tracking lives in Customer Events / Web Pixels, not legacy scripts.';

  /*
   * checkoutSandbox(audit, stackMatches) — is this a Shopify checkout /
   * thank-you page? On Shopify's extensibility checkout, ad pixels run
   * inside a sandboxed Web Pixels iframe that no MAIN-world audit can
   * see: the page's own DOM, globals and resource log carry no trace
   * of them. A "NOT FOUND" verdict there is therefore not a finding —
   * it is a limit of the audit — and every consumer must treat it as
   * such (popup suppresses the missing list, healthScore skips the
   * silent rule, the walk matrix excludes the page).
   *
   * Signals, in order of strength: the audited page's own URL is a
   * Shopify checkout URL (/checkouts/… or checkout.shopify.com), plus
   * Shopify evidence — the profiler matched Shopify, the Shopify
   * storefront global is present, or Web Pixels manager URLs are in
   * the page. The URL alone is never enough (a non-Shopify site can
   * have a /checkouts/ path), and Web Pixels loading is supporting
   * evidence, not a requirement (its loader may itself be out of
   * reach of the resource log).
   */
  var CHECKOUT_SANDBOX_NOTE = 'This is a Shopify checkout page. On Shopify\u2019s extensibility checkout, ad pixels run inside a sandboxed Web Pixels iframe that no browser-side audit can see — so \u201cnot found\u201d here does not mean \u201cnot installed\u201d. Check the pixels in Shopify Admin \u2192 Settings \u2192 Customer events (Web Pixels), or in each platform\u2019s own test tools (Meta Test Events, GA4 DebugView).';

  function checkoutSandbox(audit, stackMatches) {
    audit = audit || {};
    var pageUrl = String(audit.url || '');
    var urls = allUrls(audit);
    var checkoutUrlSeen = pageUrl.indexOf('/checkouts/') >= 0 ||
      pageUrl.indexOf('checkout.shopify.com') >= 0 ||
      urls.some(function (u) {
        var s = String(u);
        return s.indexOf('/checkouts/') >= 0 || s.indexOf('checkout.shopify.com') >= 0;
      });
    var webPixels = urls.some(function (u) {
      var s = String(u);
      return s.indexOf('web-pixels-manager') >= 0 || s.indexOf('shopify.web.pixels') >= 0 ||
        s.indexOf('web-pixels') >= 0;
    });
    var matched = safeArr(stackMatches).some(function (m) {
      return m && (m.id === 'shopify' || m.sigId === 'shopify');
    });
    var globalHit = !!((audit.stackCtx && safeArr(audit.stackCtx.globalsPresent)
      .indexOf('Shopify') >= 0));
    var isShopify = matched || globalHit || webPixels;
    var signals = [];
    if (checkoutUrlSeen) signals.push('A Shopify checkout URL was seen.');
    if (webPixels) signals.push('Web Pixels manager is loading — the extensibility-era tracking surface.');
    if (globalHit) signals.push('The Shopify storefront object is present in the page.');
    var sandbox = isShopify && checkoutUrlSeen;
    return {
      sandbox: sandbox,
      isShopify: isShopify,
      isCheckoutPage: checkoutUrlSeen,
      webPixels: webPixels,
      signals: signals,
      note: sandbox ? CHECKOUT_SANDBOX_NOTE : ''
    };
  }

  function shopifyCheck(audit, stackMatches) {
    audit = audit || {};
    var matched = safeArr(stackMatches).some(function (m) {
      return m && (m.id === 'shopify' || m.sigId === 'shopify');
    });
    var globalHit = !!((audit.stackCtx && safeArr(audit.stackCtx.globalsPresent)
      .indexOf('Shopify') >= 0));
    var isShopify = matched || globalHit;
    var signals = [];
    if (matched) signals.push('Technology profiler matched Shopify on this page.');
    if (globalHit) signals.push('The Shopify storefront object is present in the page.');
    var webPixels = false, checkoutSeen = false, legacySeen = false;
    allUrls(audit).forEach(function (u) {
      var s = String(u);
      if (s.indexOf('web-pixels-manager') >= 0 || s.indexOf('shopify.web.pixels') >= 0 ||
          s.indexOf('web-pixels') >= 0) {
        if (!webPixels) signals.push('Web Pixels manager is loading — the extensibility-era tracking surface.');
        webPixels = true;
      }
      if (s.indexOf('/checkouts/') >= 0 || s.indexOf('checkout.shopify.com') >= 0) {
        if (!checkoutSeen) signals.push('A Shopify checkout URL was seen (' + (s.indexOf('checkout.shopify.com') >= 0 ? 'checkout.shopify.com' : '/checkouts/') + ').');
        checkoutSeen = true;
      }
      if (s.indexOf('checkout.liquid') >= 0) legacySeen = true;
    });
    var era = 'unknown';
    if (webPixels) era = 'extensibility';
    else if (legacySeen) era = 'legacy';
    var sb = checkoutSandbox(audit, stackMatches);
    return {
      isShopify: isShopify,
      signals: signals,
      checkoutEra: isShopify ? era : 'unknown',
      note: isShopify ? SHOPIFY_DEADLINE_NOTE : '',
      checkoutSandbox: sb.sandbox,
      sandboxNote: sb.note,
      sandboxSignals: sb.signals
    };
  }

  /* ---------- 12. signal-loss risk indicator ---------- */

  var SIGNAL_LOSS_RANGE = 'Industry measurements put browser-only signal loss at roughly 30–50% (Safari/iOS restrictions and ad blockers). This is a range for setups like this — not a measurement of this store.';

  function signalLossRisk(audit, consent, dedup) {
    var dedupList = safeArr(dedup);
    var noEventId = dedupList.some(function (d) { return d && d.hasEventId === false; });
    var states = (consent && consent.states) || null;
    var deniedOrUnset = false;
    if (states) {
      deniedOrUnset = ['ad_storage', 'analytics_storage'].some(function (t) {
        return states[t] === 'denied' || states[t] === 'unset' || !states[t];
      });
    }
    var noConsentSignals = !consent || consent.present === false;
    var factors = [
      { label: 'No event_id on purchase events (dedup not ready)', present: noEventId },
      { label: 'Consent defaults denied or unset', present: deniedOrUnset && !noConsentSignals },
      { label: 'No Consent Mode signals at all', present: noConsentSignals },
      { label: 'Browser-only setup (no server-side evidence a browser could see)', present: true }
    ];
    var presentCount = factors.filter(function (f) { return f.present; }).length;
    return {
      factors: factors,
      level: presentCount >= 2 ? 'higher' : 'typical',
      rangeText: SIGNAL_LOSS_RANGE
    };
  }

  /* ---------- 13. Google Tag Gateway / first-party serving ---------- */

  var GOOGLE_HOSTS = {
    'googletagmanager.com': 1, 'www.googletagmanager.com': 1,
    'google-analytics.com': 1, 'www.google-analytics.com': 1,
    'ssl.google-analytics.com': 1
  };

  function tagGateway(audit) {
    var evidence = {};
    var ctx = (audit && audit.stackCtx) || {};
    safeArr(ctx.srcs).forEach(function (u) {
      var s = String(u);
      if (!/gtm\.js/.test(s) && !/gtag\/js/.test(s) && !/gtag\.js/.test(s) &&
          !/google-analytics/.test(s)) return;
      var host = hostOfUrl(s);
      if (host && !GOOGLE_HOSTS[host]) evidence[host] = true;
    });
    var hosts = Object.keys(evidence).sort();
    return { detected: hosts.length > 0, evidence: hosts };
  }

  /* ---------- 14. PII in event payloads (names + kind only) ---------- */

  var EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  function looksLikePhone(s) {
    /* A phone-shaped RUN inside the value: at least ten digits in one
     * unbroken span, allowing a leading + and space/dash separators. */
    var m = /\+?\d[\d -]{8,}\d/.exec(s);
    if (!m) return false;
    return m[0].replace(/[^\d]/g, '').length >= 10;
  }
  function scanValueForPii(v, depth) {
    if (typeof v === 'string') {
      if (EMAIL_RE.test(v)) return 'email';
      if (looksLikePhone(v)) return 'phone';
      return null;
    }
    if (v && typeof v === 'object' && depth < 1) {
      var keys = Object.keys(v);
      for (var i = 0; i < keys.length; i++) {
        var r = scanValueForPii(v[keys[i]], depth + 1);
        if (r) return r;
      }
    }
    if (Array.isArray(v) && depth < 1) {
      for (var j = 0; j < v.length; j++) {
        var r2 = scanValueForPii(v[j], depth + 1);
        if (r2) return r2;
      }
    }
    return null;
  }

  function piiScan(audit) {
    var out = [];
    var seen = {};
    safeArr(audit && audit.eventParams).forEach(function (e) {
      if (!e || !e.params || typeof e.params !== 'object') return;
      Object.keys(e.params).forEach(function (field) {
        var kind = scanValueForPii(e.params[field], 0);
        if (!kind) return;
        var k = e.sigId + '|' + e.event + '|' + field + '|' + kind;
        if (seen[k]) return;
        seen[k] = true;
        /* Field NAME and kind only — the matched value never leaves. */
        out.push({ sigId: e.sigId, event: e.event, field: field, kind: kind });
      });
    });
    return out;
  }

  /* ---------- 15. Enhanced Conversions presence ---------- */

  var EC_KEYS = {
    user_data: 1, em: 1, ph: 1, fn: 1, ln: 1, hashed_email: 1,
    sha256_email_address: 1, sha256_phone_number: 1, email: 1,
    phone_number: 1, first_name: 1, last_name: 1
  };

  function enhancedConversions(audit) {
    var evidence = [];
    var seen = {};
    function note(s) { if (!seen[s]) { seen[s] = true; evidence.push(s); } }
    safeArr(audit && audit.eventParams).forEach(function (e) {
      if (!e || !e.params || typeof e.params !== 'object') return;
      Object.keys(e.params).forEach(function (k) {
        if (EC_KEYS[k]) {
          note("Event parameter '" + k + "' seen on " + pname(e.sigId) + ' ' + (e.event || ''));
        }
        var v = e.params[k];
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          Object.keys(v).forEach(function (sub) {
            if (EC_KEYS[sub]) {
              note("Event parameter '" + k + '.' + sub + "' seen on " + pname(e.sigId) + ' ' + (e.event || ''));
            }
          });
        }
      });
    });
    safeArr(audit && audit.gaRequests).forEach(function (u) {
      var q = parseQuery(u);
      Object.keys(q).forEach(function (k) {
        var base = k.split('.')[0];
        if (EC_KEYS[k] || EC_KEYS[base] && (k === 'em' || k.indexOf('em.') === 0)) {
          note("GA request parameter '" + k + "' seen");
        }
      });
    });
    return { seen: evidence.length > 0, evidence: evidence };
  }

  /* ---------- 16. Product JSON-LD sanity ---------- */

  function jsonLdCheck(audit) {
    var ld = (audit && audit.jsonLd) || null;
    var types = safeArr(ld && ld.types).map(String).slice(0, 20);
    var entries = safeArr(ld && (ld.entries || ld.products));
    var products = entries.filter(function (e) {
      return e && (e.type === 'Product' || !e.type);
    }).map(function (e) {
      var has = (e && e.has) || {};
      var missing = [];
      if (!has.name) missing.push('name');
      if (!has.offers) missing.push('offers');
      else {
        if (!has.price) missing.push('price');
        if (!has.priceCurrency) missing.push('priceCurrency');
        if (!has.availability) missing.push('availability');
      }
      return { missing: missing };
    });
    var note;
    if (products.length === 0) {
      note = 'No Product JSON-LD found on this page — a product page without it is invisible to AI shopping assistants and rich results.';
    } else if (products.some(function (p) { return p.missing.length > 0; })) {
      note = 'Product JSON-LD is present but incomplete — the missing fields are listed per product; AI shopping surfaces and rich results need the full set.';
    } else {
      note = 'Product JSON-LD carries the fields AI shopping surfaces and rich results look for.';
    }
    return { types: types, products: products, note: note };
  }

  /* ---------- 17. present but blocked (v3.1) ---------- */

  var BLOCKED_REASON = 'Script is on the page but the tag never ran — likely blocked (ad blocker / consent hold) or failed to load.';

  /* Signature definitions enrich the evidence (the global's name, the
   * endpoint hosts) when the library happens to be loaded alongside
   * quality.js — the panel loads it, the popup and report do not.
   * Enrichment only: detection below never depends on it, and without
   * it the evidence falls back to what the audit itself proves. */
  function sigDef(id) {
    try {
      var S = global.SyncOpsSignatures;
      if (!S) return null;
      if (typeof S.byId === 'function') return S.byId(id);
      var list = S.SIGNATURES || [];
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].id === id) return list[i];
      }
    } catch (e) { /* signatures are enrichment only */ }
    return null;
  }

  /*
   * The third state beside found / missing: the loader is sitting in
   * the page and the tag never ran.
   *
   * Why this keys off `signals`, not `found`: the detector sets
   * found = any signal OR any captured ID, and the loader script alone
   * is a signal — so the canonical blocked tag reports found === TRUE
   * (the detector counts the loader itself as presence). Judged on the
   * signals, the state is exact:
   *   script === true   a <script src> matching the tag's loader is in
   *                     the DOM — signals.script is matched against
   *                     real script elements, never the resource log,
   *                     so this is DOM presence, not a fetched file
   *   global !== true   the library's page global never appeared
   *   network !== true  no request to the tag's endpoints appears in
   *                     the page's own resource log
   *   ids / events empty — nothing was configured or fired that the
   *                     audit can see
   *
   * False-positive discipline:
   *   - A tag delivered only through a tag manager has no loader
   *     element of its own in the DOM, so its script signal stays
   *     false and it is never flagged — only a tag whose OWN loader
   *     is in the page can qualify.
   *   - Inline-stub snippets (Meta, TikTok) create a stub global and
   *     queue the init ID before the library loads, so a blocked
   *     library there shows global + IDs with no network — exactly
   *     the shape of a consent-held working pixel. That state is
   *     deliberately NOT flagged: calling it blocked would accuse
   *     every consent-held pixel.
   *   - The verdict is 'likely', never a certainty: an ad blocker, a
   *     consent tool holding the library, and a plain failed load are
   *     indistinguishable from outside the page — hence one shared
   *     reason string that names all three.
   */
  function blockedTags(audit) {
    var out = [];
    var seen = {};
    safeArr(audit && audit.tags).forEach(function (t) {
      if (!t || !t.id || seen[t.id]) return;
      var sig = t.signals || {};
      if (sig.script !== true || sig.global || sig.network) return;
      if (safeArr(t.ids).length > 0 || safeArr(t.events).length > 0) return;
      seen[t.id] = true;
      var def = sigDef(t.id);
      var evidence = [];
      var urls = safeArr(t.scriptUrls).filter(function (u) {
        return typeof u === 'string' && u !== '';
      });
      if (urls.length > 0) {
        urls.forEach(function (u) {
          evidence.push('loader script ' + u + ' is in the page');
        });
      } else {
        evidence.push('a loader script element for this tag is in the page');
      }
      var globals = def ? safeArr(def.globals) : [];
      evidence.push(globals.length > 0
        ? 'no ' + globals.join(' / ') + ' global on the page'
        : "the tag's page global never appeared");
      var hosts = def ? safeArr(def.resourceHosts) : [];
      evidence.push(hosts.length > 0
        ? 'no requests to ' + hosts.join(' or ') + ' in the page resource log'
        : "no requests to the tag's endpoints in the page resource log");
      evidence.push('no ID was captured and no events were observed from it');
      out.push({
        sigId: t.id,
        name: t.name || t.id,
        evidence: evidence,
        confidence: 'likely',
        reason: BLOCKED_REASON
      });
    });

    /* GTM has no row of its own in tags[] — its state lives in
     * audit.gtm. A container ID reaches the audit from the live
     * google_tag_manager registry (the container ran) or parsed out of
     * a gtm.js script URL in the page (proves only that the loader was
     * there). The discriminator is the dataLayer: a running container
     * pushes gtm.js / gtm.dom / gtm.load lifecycle events into it and
     * they stay there, so a known container with no lifecycle events
     * means the container never ran. (A site that renames its
     * dataLayer can look like this while running — one more reason
     * the verdict is 'likely'.) Without a dataLayerLog — a pre-v3
     * audit — GTM is not judged at all. */
    var gtm = (audit && audit.gtm) || null;
    var containers = gtm
      ? safeArr(gtm.containers).filter(function (c) { return typeof c === 'string' && c !== ''; })
      : [];
    if (containers.length > 0 && audit && Array.isArray(audit.dataLayerLog) && !seen.gtm) {
      var ran = audit.dataLayerLog.some(function (e) {
        return e && typeof e.event === 'string' && e.event.indexOf('gtm.') === 0;
      });
      if (!ran) {
        seen.gtm = true;
        out.push({
          sigId: 'gtm',
          name: 'Google Tag Manager',
          evidence: [
            'loader script gtm.js for container ' + containers.join(', ') + ' is in the page',
            'no gtm.js / gtm.dom / gtm.load lifecycle events in the dataLayer — a running container pushes them',
            'no events were observed from the container'
          ],
          confidence: 'likely',
          reason: BLOCKED_REASON
        });
      }
    }
    return out;
  }

  function blockedSummary(audit) {
    var blocked = blockedTags(audit);
    return {
      count: blocked.length,
      sigIds: blocked.map(function (b) { return b.sigId; })
    };
  }

  /* ---------- 18. one-click fix library ---------- */

  var FIX_LIBRARY = {
    MISSING_VALUE: {
      title: 'Purchase fired without a value',
      steps: [
        'Find where the purchase event is fired (theme code, app or GTM tag) and confirm the order total is available at that moment.',
        'Pass the order total as the event\'s value parameter — the numeric total, not a formatted string.',
        'Re-run the audit on a test order and confirm the purchase now carries a value.'
      ]
    },
    ZERO_VALUE: {
      title: 'Purchase fired with value 0',
      steps: [
        'Check whether the event fires before the order total is known (too-early trigger) and move it after the total is set.',
        'Confirm the value variable actually holds the order total on the thank-you / order-status page.',
        'Place a test order and verify the purchase event carries the real total, not 0.'
      ]
    },
    MISSING_CURRENCY: {
      title: 'Purchase fired without a currency',
      steps: [
        'Add the store\'s currency code (e.g. USD, EUR, BDT) as the currency parameter wherever the purchase event is built.',
        'If a GTM tag builds the event, set currency in the tag\'s event parameters rather than editing theme code.',
        'Re-audit a test purchase and confirm currency now rides with value.'
      ]
    },
    MISSING_TXN: {
      title: 'GA4 purchase without a transaction_id',
      steps: [
        'Pass the store\'s order ID as transaction_id on the purchase event — it is how GA4 deduplicates repeat fires.',
        'On Shopify/WooCommerce, use the platform\'s order id variable in the purchase data layer push or Customer Events pixel.',
        'Reload the thank-you page after a test order: with transaction_id set, GA4 should count the order once.'
      ]
    },
    MISSING_ITEMS: {
      title: 'Purchase fired with no items',
      steps: [
        'Include the purchased products as an items array on the purchase event, one entry per product.',
        'Give each item at least an item_id or item_name; add price and quantity where the platform exposes them.',
        'Re-audit a test purchase and confirm the items array is present and non-empty.'
      ]
    },
    DUPLICATE: {
      title: 'Same pixel installed more than once',
      steps: [
        'List every place the pixel could be installed: theme code, platform apps, Google Tag Manager, and (on Shopify) Web Pixels.',
        'Keep exactly one install — GTM is usually the easiest to govern — and remove or disable the others.',
        'Reload the page and re-audit: the duplicate warning should be gone and each event should fire once.'
      ]
    },
    CONSENT_ABSENT: {
      title: 'No Consent Mode signals on a page running Google tags',
      steps: [
        'Install a consent banner that speaks Google Consent Mode v2 (most CMPs do) and set denied defaults before any tag loads.',
        'Confirm the defaults fire before the Google tag — order matters: consent default first, then gtag/GTM.',
        'Re-audit and check the consent decode now shows the four states instead of no signals.'
      ]
    },
    FIRED_WHILE_DENIED: {
      title: 'Ad tags fired while ad_storage was denied',
      steps: [
        'First check whether these were cookieless pings (no cookies set, no identifiers sent) — those are legal and expected under Consent Mode.',
        'If full tag fires happened after denial, gate the tag on the consent update in your CMP or GTM consent settings.',
        'Run the reject-all consent test again: after rejecting, only cookieless pings should remain.'
      ]
    }
  };

  /* ---------- 19. history-safe copy (v3.1.1) ---------- */

  /*
   * stripParamsForStore(audit) — the copy of an audit that may be
   * PERSISTED (pa_history) or EXPORTED (history file). The live audit
   * keeps real parameter values — the user is standing on the page and
   * the current view is unchanged — but a stored copy must never keep
   * them: an event parameter can carry a customer's email, phone or
   * order total, and history lives on disk and leaves the browser in
   * an export file. So every parameter VALUE is replaced by a shape
   * descriptor that keeps everything the stored views legitimately
   * need — event names, platforms, parameter KEYS, item counts, and
   * the fact a value was present:
   *
   *   scalar (string / number / boolean / null) -> '<value>'
   *   array                                     -> '<N items>' ('<1 item>')
   *   object                                    -> same keys, values stripped recursively
   *
   * Detector metadata is shape, not data, and survives verbatim:
   * `__itemsCount` (a count) and `__firstItemKeys` (a list of key
   * NAMES). Item fields (items / contents / products) already hold a
   * count number by detector construction and keep it. GA request URLs
   * get the same treatment per query parameter: `en`, `gcs` and `gcd`
   * (event name + consent state codes — the decode inputs) keep their
   * values; every other parameter's value becomes '<value>' (URL-encoded
   * in the string), and prN keys survive so item counts still parse.
   *
   * The input is never mutated — a deep copy is returned. Validators
   * in this file recognise the descriptors (isStrippedValue /
   * strippedItemsCount), so a stored audit re-renders and re-validates
   * without inventing missing-field errors, and diffs — which compare
   * tag IDs, event names and issue keys only — are unaffected.
   */
  var STRIPPED_SCALAR = '<value>';
  function shapeParamValue(key, v, depth) {
    if (key === '__itemsCount' && typeof v === 'number') return v;
    if (key === '__firstItemKeys' && Array.isArray(v)) return v.slice();
    if ((key === 'items' || key === 'contents' || key === 'products') &&
        typeof v === 'number') return v;
    if (Array.isArray(v)) {
      return '<' + v.length + (v.length === 1 ? ' item>' : ' items>');
    }
    if (v !== null && typeof v === 'object') {
      if (depth >= 2) return STRIPPED_SCALAR;
      var out = {};
      Object.keys(v).forEach(function (k) {
        out[k] = shapeParamValue(k, v[k], depth + 1);
      });
      return out;
    }
    return STRIPPED_SCALAR;
  }
  var GA_KEEP_VALUE_KEYS = { en: 1, gcs: 1, gcd: 1 };
  function stripGaRequestUrl(url) {
    var s = String(url || '');
    var qi = s.indexOf('?');
    if (qi < 0) return s;
    var head = s.slice(0, qi + 1);
    var rest = s.slice(qi + 1);
    var frag = '';
    var hash = rest.indexOf('#');
    if (hash >= 0) { frag = rest.slice(hash); rest = rest.slice(0, hash); }
    var pairs = rest.split('&').map(function (pair) {
      if (!pair) return pair;
      var eq = pair.indexOf('=');
      var k = eq < 0 ? pair : pair.slice(0, eq);
      var key = k;
      try { key = decodeURIComponent(k.replace(/\+/g, ' ')); } catch (e) { /* keep raw */ }
      if (GA_KEEP_VALUE_KEYS[key]) return pair;
      return k + '=%3Cvalue%3E';
    });
    return head + pairs.join('&') + frag;
  }
  function stripParamsForStore(audit) {
    if (!audit || typeof audit !== 'object') return audit;
    var copy;
    try { copy = JSON.parse(JSON.stringify(audit)); }
    catch (e) { return audit; }
    if (Array.isArray(copy.eventParams)) {
      copy.eventParams = copy.eventParams.map(function (e) {
        if (!e || !e.params || typeof e.params !== 'object' || Array.isArray(e.params)) return e;
        var params = {};
        Object.keys(e.params).forEach(function (k) {
          params[k] = shapeParamValue(k, e.params[k], 0);
        });
        return { sigId: e.sigId, event: e.event, params: params };
      });
    }
    if (Array.isArray(copy.gaRequests)) {
      copy.gaRequests = copy.gaRequests.map(stripGaRequestUrl);
    }
    return copy;
  }

  var api = {
    validatePayloads: validatePayloads,
    purchaseEventsObserved: purchaseEventsObserved,
    decodeConsent: decodeConsent,
    dedupReadiness: dedupReadiness,
    healthScore: healthScore,
    RUBRIC: RUBRIC,
    cantSeeChecklist: cantSeeChecklist,
    diffAudits: diffAudits,
    toCSV: toCSV,
    toJSON: toJSON,
    idConsistency: idConsistency,
    consentTestDiff: consentTestDiff,
    duplicateExplainers: duplicateExplainers,
    shopifyCheck: shopifyCheck,
    checkoutSandbox: checkoutSandbox,
    signalLossRisk: signalLossRisk,
    tagGateway: tagGateway,
    piiScan: piiScan,
    enhancedConversions: enhancedConversions,
    jsonLdCheck: jsonLdCheck,
    blockedTags: blockedTags,
    blockedSummary: blockedSummary,
    FIX_LIBRARY: FIX_LIBRARY,
    stripParamsForStore: stripParamsForStore
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.SyncOpsQuality = api;
})(typeof window !== 'undefined' ? window : this);
