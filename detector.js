/*
 * SyncOps Pixel Auditor — page-side detector (v2).
 *
 * Runs in the page's MAIN world — injected with chrome.scripting when the
 * user clicks "Audit this page", or registered as a content script for one
 * domain during a funnel walk. Detection is data-driven: signatures.js holds
 * the tag library (~30 signatures); this file holds the match engine plus
 * the per-tag EXTRACTORS that read the queues a generic signature cannot
 * (init calls, observed events, duplicate warnings).
 *
 * Three signals are combined for every signature, and the result says which
 * ones proved presence:
 *   global  — the library's page global exists (fbq, ttq, _paq…)
 *   script  — a <script src> matches the tag's known loader URL
 *   network — the page's own resource log (performance entries) shows a
 *             request to the tag's endpoint — this catches fired beacons
 *             (facebook.com/tr, google-analytics.com/g/collect…) even when
 *             the global is wrapped or renamed by a tag manager.
 *
 * What it can NEVER see, by design of the web platform:
 *   - server-side Conversions API traffic (server -> platform, invisible
 *     from any browser), and
 *   - pixels that live inside cross-origin iframes.
 * The popup prints both limits on its face.
 *
 * No network calls. No storage. The result is a plain JSON object placed on
 * window.__SYNCOPS_AUDIT_RESULT__ for the popup, and posted to the walk
 * bridge (walk-bridge.js) when a funnel walk is recording.
 *
 * v2.1 additions (additive — every v2 field is unchanged): `eventParams`
 * carries the capped parameter object of each readable queue call, and
 * `gaRequests` the GA4 collection URLs from the resource log; quality.js
 * turns both into payload validation, consent decoding and dedup checks.
 *
 * v3 addition (additive): when the profiler dataset (stack-data.js) was
 * injected before this file, the result also carries `stackCtx` — the raw
 * signal bundle the stack matcher consumes (see collectStackCtx below).
 * Without the dataset, stackCtx is null and the audit is exactly v2.1's.
 *
 * v3.1 addition (additive): each tag also carries `scriptUrls` — the DOM
 * loader scripts that matched its signature — so quality.js can name the
 * seen loader in its "present but blocked" evidence.
 */
(function (global) {
  'use strict';

  var S = global.SyncOpsSignatures || null;

  /* The nine funnel events, in funnel order — also the matrix columns. */
  var FUNNEL_EVENTS = [
    'PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout',
    'AddPaymentInfo', 'Purchase', 'Lead', 'CompleteRegistration', 'Search'
  ];

  /* ---------- small helpers ---------- */

  function toArray(x) {
    try { return Array.prototype.slice.call(x || []); } catch (e) { return []; }
  }
  function uniq(a) {
    var seen = {}, out = [];
    a.forEach(function (v) {
      if (v !== null && v !== undefined && v !== '' && !seen[v]) { seen[v] = 1; out.push(v); }
    });
    return out;
  }
  function countMap(a) {
    var m = {};
    a.forEach(function (v) { m[v] = (m[v] || 0) + 1; });
    return m;
  }
  function orderedEvents(mapped) {
    return FUNNEL_EVENTS.filter(function (s) { return mapped.indexOf(s) >= 0; });
  }
  function mapEvents(raw, table) {
    var out = [];
    raw.forEach(function (e) {
      var m = table[e];
      if (m && out.indexOf(m) < 0) out.push(m);
    });
    return orderedEvents(out);
  }
  function scriptSrcs(doc) {
    var out = [];
    try {
      var els = doc.getElementsByTagName('script');
      for (var i = 0; i < els.length; i++) {
        if (els[i] && els[i].src) out.push(String(els[i].src));
      }
    } catch (e) { /* no scripts readable */ }
    return out;
  }
  function resourceEntries(win) {
    var out = [];
    try {
      var perf = win.performance;
      if (perf && typeof perf.getEntriesByType === 'function') {
        toArray(perf.getEntriesByType('resource')).forEach(function (e) {
          if (e && e.name) {
            out.push({ name: String(e.name), initiatorType: String(e.initiatorType || '') });
          }
        });
      }
    } catch (e) { /* resource log unavailable on this page */ }
    return out;
  }
  /*
   * Parameter capture (v2.1) — the raw parameter object riding on a queue
   * call (fbq('track','Purchase',{…}), a dataLayer push, ttq.track(…,{…})…),
   * shallow-copied and capped so an audit result can never blow up:
   * at most 40 keys, strings truncated to 120 chars, nested objects kept
   * one level deep (primitive values only), item arrays (items / contents /
   * products, or any array of objects) replaced by their count plus
   * __itemsCount and the first item's key names (__firstItemKeys) — the
   * quality layer needs counts and field presence, never the catalogue.
   */
  var ITEM_ARRAY_KEYS = { items: 1, contents: 1, products: 1, item_ids: 1 };
  function capString(v) {
    v = String(v);
    return v.length > 120 ? v.slice(0, 120) : v;
  }
  function capValue(v, depth) {
    if (v === null) return null;
    var t = typeof v;
    if (t === 'number' || t === 'boolean') return v;
    if (t === 'string') return capString(v);
    if (Array.isArray(v)) {
      var out = [];
      for (var i = 0; i < v.length && out.length < 5; i++) {
        var el = v[i];
        if (el === null || typeof el === 'number' || typeof el === 'boolean') out.push(el);
        else if (typeof el === 'string') out.push(capString(el));
      }
      return out;
    }
    if (t === 'object' && depth < 1) {
      var sub = {}, keys = Object.keys(v), n = 0;
      for (var j = 0; j < keys.length && n < 15; j++) {
        var cv = capValue(v[keys[j]], depth + 1);
        if (cv !== undefined) { sub[keys[j]] = cv; n++; }
      }
      return sub;
    }
    return undefined; /* functions and deeper structures are dropped */
  }
  function noteItems(out, arr) {
    out.__itemsCount = Math.max(out.__itemsCount || 0, arr.length);
    if (arr.length > 0 && arr[0] && typeof arr[0] === 'object' && !out.__firstItemKeys) {
      out.__firstItemKeys = Object.keys(arr[0]).slice(0, 20);
    }
  }
  function capParams(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var out = {}, keys = Object.keys(raw);
    /* The fields the quality layer validates are processed FIRST, so a
     * parameter object stuffed with dozens of junk keys can never push
     * value / currency / transaction_id / event_id / items past the cap. */
    var priority = ['value', 'currency', 'transaction_id', 'event_id', 'eventID',
      'eventId', 'items', 'contents', 'products', 'ecommerce'];
    var ordered = priority.filter(function (k) { return keys.indexOf(k) >= 0; })
      .concat(keys.filter(function (k) { return priority.indexOf(k) < 0; }));
    for (var i = 0; i < ordered.length; i++) {
      if (Object.keys(out).length >= 40) break;
      var key = ordered[i], v = raw[key];
      if (v === undefined || typeof v === 'function') continue;
      if (Array.isArray(v) &&
          (ITEM_ARRAY_KEYS[key] || (v.length > 0 && v[0] && typeof v[0] === 'object'))) {
        noteItems(out, v);
        out[key] = v.length;
        continue;
      }
      if (key === 'ecommerce' && v && typeof v === 'object' && !Array.isArray(v)) {
        /* GA dataLayer ecommerce nesting: lift the fields the quality
         * layer validates instead of burying them a level down. */
        var ec = v, inner = ec.items || ec.products ||
          (ec.purchase && (ec.purchase.products || ec.purchase.items)) || null;
        if (Array.isArray(inner)) noteItems(out, inner);
        var af = (ec.purchase && ec.purchase.actionField) || ec;
        if (out.value === undefined && af.revenue !== undefined) out.value = af.revenue;
        if (out.value === undefined && ec.value !== undefined) out.value = ec.value;
        if (out.currency === undefined && ec.currency !== undefined) out.currency = ec.currency;
        if (out.transaction_id === undefined && af.id !== undefined) out.transaction_id = af.id;
        continue;
      }
      var cv = capValue(v, 0);
      if (cv !== undefined) out[key] = cv;
    }
    /* Hard guarantee: never more than 40 keys, metadata included — trim
     * non-priority keys (latest first) if the item metadata overflowed. */
    var finalKeys = Object.keys(out);
    for (var j = finalKeys.length - 1; j >= 0 && Object.keys(out).length > 40; j--) {
      var fk = finalKeys[j];
      if (priority.indexOf(fk) < 0 && fk !== '__itemsCount' && fk !== '__firstItemKeys') delete out[fk];
    }
    return out;
  }
  /* Push a captured parameter object onto an extractor's paramsList, in
   * the standard-event vocabulary when the raw name maps to one. */
  function pushParams(list, table, rawEvent, rawParams, eventIdOpts) {
    var params = rawParams;
    if (eventIdOpts && typeof eventIdOpts === 'object') {
      var eid = eventIdOpts.eventID || eventIdOpts.eventId || eventIdOpts.event_id;
      if (eid !== undefined && eid !== null && params && typeof params === 'object') {
        var copy = {};
        Object.keys(params).forEach(function (k) { copy[k] = params[k]; });
        copy.event_id = String(eid);
        params = copy;
      }
    }
    var capped = capParams(params);
    if (!capped || Object.keys(capped).length === 0) return;
    list.push({ event: (table && table[rawEvent]) || rawEvent, params: capped });
  }
  function srcParam(srcs, re) {
    for (var i = 0; i < srcs.length; i++) {
      var m = srcs[i].match(re);
      if (m) return m[1];
    }
    return null;
  }
  function srcParams(srcs, re) {
    var out = [];
    srcs.forEach(function (s) {
      var m = s.match(re);
      if (m) out.push(m[1]);
    });
    return out;
  }

  /*
   * Warnings, in plain words.
   * - The same ID initialised more than once is the true duplicate case:
   *   "installed twice — a common cause of double-counted conversions".
   * - Two or more DIFFERENT IDs on one channel is a different situation and
   *   is labelled differently: "multiple pixels installed".
   */
  function buildWarnings(inits) {
    var warnings = [];
    var counts = countMap(inits);
    Object.keys(counts).forEach(function (id) {
      if (counts[id] > 1) {
        warnings.push('Pixel ' + id + ' is installed twice — a common cause of double-counted conversions.');
      }
    });
    if (Object.keys(counts).length > 1) {
      warnings.push('Multiple pixels installed on this channel (' +
        Object.keys(counts).length + ' different IDs) — fine if intentional, a common source of confusion if not.');
    }
    return warnings;
  }
  function warningsForIds(ids) {
    if (ids.length > 1) {
      return ['Multiple pixels installed on this channel (' + ids.length +
        ' different IDs) — fine if intentional, a common source of confusion if not.'];
    }
    return [];
  }

  /* ---------- per-tag event vocabularies ---------- */

  var META_EVENTS = {
    PageView: 'PageView', ViewContent: 'ViewContent', AddToCart: 'AddToCart',
    InitiateCheckout: 'InitiateCheckout', AddPaymentInfo: 'AddPaymentInfo',
    Purchase: 'Purchase', Lead: 'Lead', CompleteRegistration: 'CompleteRegistration',
    Search: 'Search'
  };
  var GOOGLE_EVENTS = { /* GA4 names */
    page_view: 'PageView', view_item: 'ViewContent', view_item_list: 'ViewContent',
    add_to_cart: 'AddToCart', begin_checkout: 'InitiateCheckout',
    add_payment_info: 'AddPaymentInfo', purchase: 'Purchase',
    generate_lead: 'Lead', sign_up: 'CompleteRegistration', search: 'Search'
  };
  var TIKTOK_EVENTS = {
    ViewContent: 'ViewContent', AddToCart: 'AddToCart', InitiateCheckout: 'InitiateCheckout',
    AddPaymentInfo: 'AddPaymentInfo', PlaceAnOrder: 'Purchase', CompletePayment: 'Purchase',
    SubmitForm: 'Lead', CompleteRegistration: 'CompleteRegistration', Search: 'Search'
  };
  var PINTEREST_EVENTS = {
    pagevisit: 'PageView', addtocart: 'AddToCart', checkout: 'Purchase',
    lead: 'Lead', signup: 'CompleteRegistration', search: 'Search'
  };
  var SNAPCHAT_EVENTS = {
    PAGE_VIEW: 'PageView', VIEW_CONTENT: 'ViewContent', ADD_CART: 'AddToCart',
    START_CHECKOUT: 'InitiateCheckout', ADD_BILLING: 'AddPaymentInfo',
    PURCHASE: 'Purchase', SIGN_UP: 'CompleteRegistration', SEARCH: 'Search'
  };
  var REDDIT_EVENTS = {
    PageVisit: 'PageView', ViewContent: 'ViewContent', AddToCart: 'AddToCart',
    Purchase: 'Purchase', Lead: 'Lead', SignUp: 'CompleteRegistration', Search: 'Search'
  };
  var BING_EVENTS = { /* UET custom events most often reuse GA4-style names */
    page_view: 'PageView', view_item: 'ViewContent', add_to_cart: 'AddToCart',
    begin_checkout: 'InitiateCheckout', add_payment_info: 'AddPaymentInfo',
    purchase: 'Purchase', generate_lead: 'Lead', sign_up: 'CompleteRegistration',
    search: 'Search'
  };
  var KLAVIYO_EVENTS = { /* _learnq track names */
    'Viewed Product': 'ViewContent', 'Added to Cart': 'AddToCart',
    'Started Checkout': 'InitiateCheckout', 'Placed Order': 'Purchase'
  };
  var PAQ_EVENTS = { /* Matomo _paq method names */
    trackPageView: 'PageView', trackEcommerceCartUpdate: 'AddToCart',
    trackEcommerceOrder: 'Purchase', trackSiteSearch: 'Search'
  };
  var SEGMENT_EVENTS = { /* Segment ecommerce spec track names */
    'Product Viewed': 'ViewContent', 'Product Added': 'AddToCart',
    'Checkout Started': 'InitiateCheckout', 'Payment Info Entered': 'AddPaymentInfo',
    'Order Completed': 'Purchase', 'Products Searched': 'Search'
  };
  var PLAUSIBLE_EVENTS = { pageview: 'PageView' };

  /* ---------- extractors ----------
   * Keyed by signature id. Each returns { groups, ids, events, warnings }
   * (google also returns containers). Presence itself is decided by the
   * signature engine; extractors only enrich. */

  function extractMeta(win) {
    var inits = [], events = [], paramsList = [];
    var fbq = (typeof win.fbq === 'function') ? win.fbq : null;
    var queue = (fbq && fbq.queue) || (win._fbq && win._fbq.queue) || null;
    if (queue) {
      toArray(queue).forEach(function (entry) {
        var a = toArray(entry);
        if (a[0] === 'init' && a[1]) inits.push(String(a[1]));
        else if (a[0] === 'track' && a[1]) {
          events.push(String(a[1]));
          /* fbq('track', name, params, {eventID}) — params ride at [2],
           * the dedup eventID in the options object at [3]. */
          if (a[2] && typeof a[2] === 'object') pushParams(paramsList, META_EVENTS, String(a[1]), a[2], a[3]);
        }
        else if (a[0] === 'trackSingle' && a[2]) {
          events.push(String(a[2]));
          if (a[3] && typeof a[3] === 'object') pushParams(paramsList, META_EVENTS, String(a[2]), a[3], a[4]);
        }
        /* trackCustom events are site-specific; never guessed into the standard list */
      });
    }
    var ids = uniq(inits);
    return {
      groups: [{ label: 'Pixel ID', ids: ids }],
      ids: ids, events: mapEvents(events, META_EVENTS), warnings: buildWarnings(inits),
      paramsList: paramsList
    };
  }

  function extractGoogle(win) {
    var ga4 = [], ads = [], containers = [], events = [], configs = [], paramsList = [];
    var registry = win.google_tag_manager || {};
    Object.keys(registry).forEach(function (k) {
      if (/^GTM-[A-Z0-9]+$/i.test(k)) containers.push(k);
      else if (/^G-[A-Z0-9]+$/i.test(k)) ga4.push(k);
      else if (/^AW-[0-9]+/.test(k)) ads.push(k);
    });
    var dl = Array.isArray(win.dataLayer) ? win.dataLayer : [];
    dl.forEach(function (entry) {
      if (!entry) return;
      if (typeof entry === 'object' && !Array.isArray(entry) &&
          Object.prototype.toString.call(entry) !== '[object Arguments]') {
        if (entry.event) {
          events.push(String(entry.event));
          /* A dataLayer event push IS its parameter object: every key
           * other than 'event' (and GTM's own bookkeeping) is event data. */
          var rest = {}, hasRest = false;
          Object.keys(entry).forEach(function (k) {
            if (k === 'event' || k.indexOf('gtm.') === 0) return;
            rest[k] = entry[k]; hasRest = true;
          });
          if (hasRest) pushParams(paramsList, GOOGLE_EVENTS, String(entry.event), rest);
        }
        return;
      }
      var a = toArray(entry); /* arrays and gtag() arguments objects */
      if (a[0] === 'config' && a[1]) configs.push(String(a[1]));
      else if (a[0] === 'event' && a[1]) {
        events.push(String(a[1]));
        if (a[2] && typeof a[2] === 'object') pushParams(paramsList, GOOGLE_EVENTS, String(a[1]), a[2]);
      }
    });
    configs.forEach(function (id) {
      if (/^G-/.test(id)) ga4.push(id);
      else if (/^AW-/.test(id)) ads.push(id);
    });
    ga4 = uniq(ga4); ads = uniq(ads);
    var warnings = buildWarnings(configs.filter(function (id) { return /^G-/.test(id); }))
      .concat(buildWarnings(configs.filter(function (id) { return /^AW-/.test(id); })));
    return {
      groups: [
        { label: 'GA4', ids: ga4 },
        { label: 'Google Ads', ids: ads }
      ],
      ids: ga4.concat(ads), events: mapEvents(events, GOOGLE_EVENTS),
      warnings: warnings, containers: uniq(containers),
      paramsList: paramsList
    };
  }

  function extractTikTok(win, srcs) {
    var ids = [], events = [], paramsList = [];
    var ttq = win.ttq || null;
    if (ttq && ttq._i) ids = ids.concat(Object.keys(ttq._i));
    var sdk = srcParam(srcs, /sdkid=([A-Za-z0-9]+)/);
    if (sdk) ids.push(sdk);
    var queues = [];
    if (ttq && ttq.queue) queues.push(ttq.queue);
    if (ttq && ttq._i) {
      Object.keys(ttq._i).forEach(function (k) {
        var inst = ttq._i[k];
        if (inst && (inst.queue || inst._q)) queues.push(inst.queue || inst._q);
      });
    }
    queues.forEach(function (q) {
      toArray(q).forEach(function (entry) {
        var a = toArray(entry);
        if (a[0] === 'track' && a[1]) {
          events.push(String(a[1]));
          if (a[2] && typeof a[2] === 'object') pushParams(paramsList, TIKTOK_EVENTS, String(a[1]), a[2]);
        }
      });
    });
    ids = uniq(ids);
    return {
      groups: [{ label: 'Pixel ID', ids: ids }],
      ids: ids, events: mapEvents(events, TIKTOK_EVENTS), warnings: warningsForIds(ids),
      paramsList: paramsList
    };
  }

  function extractPinterest(win) {
    var inits = [], events = [], paramsList = [];
    var pintrk = (typeof win.pintrk === 'function') ? win.pintrk : null;
    var queue = (pintrk && pintrk.queue) || null;
    if (queue) {
      toArray(queue).forEach(function (entry) {
        var a = toArray(entry);
        if (a[0] === 'load' && a[1]) inits.push(String(a[1]));
        else if (a[0] === 'track' && a[1]) {
          events.push(String(a[1]));
          if (a[2] && typeof a[2] === 'object') pushParams(paramsList, PINTEREST_EVENTS, String(a[1]), a[2]);
        }
      });
    }
    var ids = uniq(inits);
    return {
      groups: [{ label: 'Tag ID', ids: ids }],
      ids: ids, events: mapEvents(events, PINTEREST_EVENTS), warnings: buildWarnings(inits),
      paramsList: paramsList
    };
  }

  function extractSnapchat(win) {
    var inits = [], events = [], paramsList = [];
    var snaptr = (typeof win.snaptr === 'function') ? win.snaptr : null;
    var queue = (snaptr && snaptr.queue) || null;
    if (queue) {
      toArray(queue).forEach(function (entry) {
        var a = toArray(entry);
        if (a[0] === 'init' && a[1]) inits.push(String(a[1]));
        else if (a[0] === 'track' && a[1]) {
          events.push(String(a[1]));
          if (a[2] && typeof a[2] === 'object') pushParams(paramsList, SNAPCHAT_EVENTS, String(a[1]), a[2]);
        }
      });
    }
    var ids = uniq(inits);
    return {
      groups: [{ label: 'Pixel ID', ids: ids }],
      ids: ids, events: mapEvents(events, SNAPCHAT_EVENTS), warnings: buildWarnings(inits),
      paramsList: paramsList
    };
  }

  function extractReddit(win) {
    var inits = [], events = [], paramsList = [];
    var rdt = (typeof win.rdt === 'function') ? win.rdt : null;
    var queue = (rdt && (rdt.callQueue || rdt.queue)) || null;
    if (queue) {
      toArray(queue).forEach(function (entry) {
        var a = toArray(entry);
        if (a[0] === 'init' && a[1]) inits.push(String(a[1]));
        else if (a[0] === 'track' && a[1]) {
          events.push(String(a[1]));
          if (a[2] && typeof a[2] === 'object') pushParams(paramsList, REDDIT_EVENTS, String(a[1]), a[2]);
        }
      });
    }
    var ids = uniq(inits);
    return {
      groups: [{ label: 'Pixel ID', ids: ids }],
      ids: ids, events: mapEvents(events, REDDIT_EVENTS), warnings: buildWarnings(inits),
      paramsList: paramsList
    };
  }

  function extractBing(win, srcs) {
    var ids = [], events = [], paramsList = [];
    var ti = srcParam(srcs, /bat\.js\?ti=([0-9]+)/) || srcParam(srcs, /bat\.bing\.com[^"']*[?&]ti=([0-9]+)/);
    if (ti) ids.push(ti);
    var q = Array.isArray(win.uetq) ? win.uetq : [];
    q.forEach(function (entry) {
      if (!entry) return;
      if (typeof entry === 'object' && !Array.isArray(entry) && entry.event) {
        events.push(String(entry.event));
        /* UET object pushes carry their data beside 'event'
         * (event_category / revenue_value / …). */
        var rest = {}, hasRest = false;
        Object.keys(entry).forEach(function (k) {
          if (k === 'event') return;
          rest[k] = entry[k]; hasRest = true;
        });
        if (hasRest) pushParams(paramsList, BING_EVENTS, String(entry.event), rest);
        return;
      }
      var a = toArray(entry);
      if (a[0] === 'event' && a[1]) {
        events.push(String(a[1]));
        if (a[2] && typeof a[2] === 'object') pushParams(paramsList, BING_EVENTS, String(a[1]), a[2]);
      }
    });
    ids = uniq(ids);
    return {
      groups: [{ label: 'UET Tag ID', ids: ids }],
      ids: ids, events: mapEvents(events, BING_EVENTS), warnings: warningsForIds(ids),
      paramsList: paramsList
    };
  }

  function extractTwitter(win) {
    var ids = [];
    var twq = win.twq || null;
    var queue = (twq && twq.queue) || null;
    if (queue) {
      toArray(queue).forEach(function (entry) {
        var a = toArray(entry);
        if (a[0] === 'config' && a[1]) ids.push(String(a[1]));
        else if (a[0] === 'event' && a[1]) {
          var m = String(a[1]).match(/^(tw-[a-z0-9]+)-/i);
          if (m) ids.push(m[1]);
        }
      });
    }
    ids = uniq(ids);
    /* X event IDs are opaque per-account strings — presence and pixel IDs
     * are reported, events are never mapped to funnel names. */
    return {
      groups: [{ label: 'Pixel ID', ids: ids }],
      ids: ids, events: [], warnings: warningsForIds(ids)
    };
  }

  function extractLinkedIn(win) {
    var ids = [];
    if (Array.isArray(win._linkedin_data_partner_ids)) {
      win._linkedin_data_partner_ids.forEach(function (v) { ids.push(String(v)); });
    }
    ids = uniq(ids);
    return {
      groups: [{ label: 'Partner ID', ids: ids }],
      ids: ids, events: [], warnings: warningsForIds(ids)
    };
  }

  function extractKlaviyo(win) {
    var events = [], paramsList = [];
    var q = Array.isArray(win._learnq) ? win._learnq : [];
    q.forEach(function (entry) {
      var a = toArray(entry);
      if (a[0] === 'track' && a[1]) {
        events.push(String(a[1]));
        if (a[2] && typeof a[2] === 'object') pushParams(paramsList, KLAVIYO_EVENTS, String(a[1]), a[2]);
      }
    });
    return {
      groups: [], ids: [], events: mapEvents(events, KLAVIYO_EVENTS), warnings: [],
      paramsList: paramsList
    };
  }

  function extractMatomo(win) {
    var ids = [], events = [];
    var q = Array.isArray(win._paq) ? win._paq : [];
    q.forEach(function (entry) {
      var a = toArray(entry);
      if (a[0] === 'setSiteId' && a[1] !== undefined) ids.push(String(a[1]));
      else if (a[0]) events.push(String(a[0]));
    });
    ids = uniq(ids);
    return {
      groups: [{ label: 'Site ID', ids: ids }],
      ids: ids, events: mapEvents(events, PAQ_EVENTS), warnings: []
    };
  }

  function extractSegment(win) {
    var events = [], paramsList = [];
    var a = win.analytics || null;
    var queues = [];
    if (Array.isArray(a)) queues.push(a);
    if (a && Array.isArray(a.queue)) queues.push(a.queue);
    queues.forEach(function (q) {
      toArray(q).forEach(function (entry) {
        if (Array.isArray(entry)) {
          var arr = toArray(entry);
          if (arr[0] === 'track' && arr[1]) {
            events.push(String(arr[1]));
            if (arr[2] && typeof arr[2] === 'object') pushParams(paramsList, SEGMENT_EVENTS, String(arr[1]), arr[2]);
          }
        } else if (entry && typeof entry === 'object' &&
                   (entry.type === 'track' || entry.method === 'track') && entry.event) {
          events.push(String(entry.event));
          var props = entry.properties || entry.arguments && entry.arguments[1];
          if (props && typeof props === 'object') pushParams(paramsList, SEGMENT_EVENTS, String(entry.event), props);
        }
      });
    });
    return {
      groups: [], ids: [], events: mapEvents(events, SEGMENT_EVENTS), warnings: [],
      paramsList: paramsList
    };
  }

  function extractPlausible(win) {
    var events = [];
    var p = win.plausible || null;
    var q = (p && p.q) || null;
    if (q) {
      toArray(q).forEach(function (entry) {
        var a = toArray(entry);
        if (a[0]) events.push(String(a[0]));
      });
    }
    return {
      groups: [], ids: [], events: mapEvents(events, PLAUSIBLE_EVENTS), warnings: []
    };
  }

  function extractHotjar(win) {
    var ids = [];
    var st = win._hjSettings || null;
    if (st && st.hjid !== undefined && st.hjid !== null) ids.push(String(st.hjid));
    return {
      groups: [{ label: 'Site ID', ids: ids }],
      ids: ids, events: [], warnings: []
    };
  }

  var EXTRACTORS = {
    meta: function (win, srcs) { return extractMeta(win); },
    google: function (win) { return extractGoogle(win); },
    tiktok: function (win, srcs) { return extractTikTok(win, srcs); },
    pinterest: function (win) { return extractPinterest(win); },
    snapchat: function (win) { return extractSnapchat(win); },
    reddit: function (win) { return extractReddit(win); },
    bing: function (win, srcs) { return extractBing(win, srcs); },
    twitter: function (win) { return extractTwitter(win); },
    linkedin: function (win) { return extractLinkedIn(win); },
    klaviyo: function (win) { return extractKlaviyo(win); },
    matomo: function (win) { return extractMatomo(win); },
    segment: function (win) { return extractSegment(win); },
    plausible: function (win) { return extractPlausible(win); },
    hotjar: function (win) { return extractHotjar(win); }
  };

  /* ---------- unidentified third-party scripts ---------- */

  function urlMatchedByAnySignature(url, srcsUnused) {
    return S.SIGNATURES.some(function (sig) {
      if ((sig.scriptPatterns || []).some(function (pat) { return url.indexOf(pat) >= 0; })) return true;
      if (S.matchResourceHosts(url, sig.resourceHosts || [])) return true;
      return (sig.idPatterns || []).some(function (src) {
        try { return new RegExp(src).test(url); } catch (e) { return false; }
      });
    });
  }

  function unidentifiedScripts(win, srcs, resources) {
    var pageHost = '';
    try { pageHost = S.hostOf((win.location || {}).href || ''); } catch (e) { /* no host */ }
    function isThirdParty(host) {
      if (!host || !pageHost) return false;
      if (host === pageHost) return false;
      if (host.slice(-(pageHost.length + 1)) === '.' + pageHost) return false;
      return true;
    }
    var hosts = {};
    function consider(url) {
      var host = S.hostOf(url);
      if (!isThirdParty(host)) return;
      if (host === 'www.googletagmanager.com' || host === 'googletagmanager.com') return; /* GTM infra row */
      if (urlMatchedByAnySignature(url)) return;
      hosts[host] = true;
    }
    srcs.forEach(consider);
    resources.forEach(function (r) {
      var path = '';
      try { path = S.parseUrl(r.name).pathname; } catch (e) { /* ignore */ }
      if (r.initiatorType === 'script' || /\.js$/i.test(path)) consider(r.name);
    });
    return Object.keys(hosts).sort().slice(0, 15);
  }

  /* GA4/gtag collection hits from the resource log — the full request
   * URLs, kept because their query string is where Consent Mode (gcs/gcd)
   * and the fired event parameters actually live. Capped at 50. */
  function gaCollectUrls(resourceUrls) {
    var out = [];
    resourceUrls.forEach(function (u) {
      if (out.length >= 50) return;
      var host = '', path = '';
      try { host = S.hostOf(u); path = S.parseUrl(u).pathname || ''; } catch (e) { return; }
      if ((host === 'google-analytics.com' ||
           host.slice(-('.google-analytics.com').length) === '.google-analytics.com') &&
          path.indexOf('/collect') >= 0) {
        out.push(u);
      }
    });
    return out;
  }

  /* ---------- stack profiler signal collection (v3) ----------
   * The profiler dataset (stack-data.js, global SyncOpsStackData) defines
   * ~260 technology fingerprints over signals this detector does not
   * otherwise read: extra page globals, <meta> contents, cookie NAMES and
   * DOM markers. When the dataset is present, collect those signals into
   * `stackCtx`, the exact bundle SyncOpsStack.match(ctx) consumes:
   *   { globalsPresent, globalValues, srcs, resourceUrls, meta,
   *     cookieNames, domSelectorsPresent }
   * Probe lists are built FROM the dataset at runtime (never hardcoded),
   * so a dataset update needs no detector change. Probing is bounded:
   * one window read per unique global, one querySelector per unique meta
   * name and per unique DOM selector. Cookie values are never read —
   * names only. Every probe is individually guarded: a hostile page or a
   * malformed dataset entry (e.g. an invalid selector) can cost a signal,
   * never the audit. */

  function collectStackCtx(win, doc, data, srcs, resourceUrls) {
    var stack = (data && data.STACK) || [];
    var globalNames = {}, metaNames = {}, selectorNames = {}, versionGlobals = {};
    stack.forEach(function (fp) {
      var sig = (fp && fp.signals) || {};
      (sig.globals || []).forEach(function (g) { globalNames[g] = true; });
      Object.keys(sig.meta || {}).forEach(function (n) { metaNames[n] = true; });
      (sig.dom || []).forEach(function (s) { selectorNames[s] = true; });
      if (fp.version && fp.version.from === 'global') {
        (sig.globals || []).forEach(function (g) { versionGlobals[g] = true; });
      }
    });

    var globalsPresent = Object.keys(globalNames).filter(function (g) {
      try { return typeof win[g] !== 'undefined'; } catch (e) { return false; }
    });

    /* Version carriers: only the handful of globals whose dataset entry
     * extracts its version from a global value. A string/number global is
     * captured as-is; library objects expose the version on a well-known
     * property instead (jQuery.fn.jquery, Vue.version, gsap.version) —
     * capture that string. Everything truncated to 80 chars. */
    var globalValues = {};
    Object.keys(versionGlobals).forEach(function (g) {
      try {
        var v = win[g];
        if (v === null || v === undefined) return;
        var t = typeof v;
        if (t === 'string' || t === 'number') { globalValues[g] = String(v).slice(0, 80); return; }
        var carrier = null;
        if (typeof v.version === 'string') carrier = v.version;
        else if (v.fn && typeof v.fn.jquery === 'string') carrier = v.fn.jquery;
        if (carrier) globalValues[g] = carrier.slice(0, 80);
      } catch (e) { /* unreadable global — skip it */ }
    });

    var meta = {};
    if (typeof doc.querySelector === 'function') {
      Object.keys(metaNames).forEach(function (name) {
        try {
          var el = doc.querySelector('meta[name="' + name + '"]') ||
                   doc.querySelector('meta[property="' + name + '"]');
          if (!el) return;
          var content = (typeof el.getAttribute === 'function' && el.getAttribute('content')) ||
                        el.content || '';
          if (content) meta[name] = String(content).slice(0, 200);
        } catch (e) { /* meta unreadable — skip it */ }
      });
    }

    /* Cookie NAMES only — values are never read into the result. */
    var cookieNames = [];
    try {
      var raw = doc.cookie ? String(doc.cookie) : '';
      raw.split(';').forEach(function (pair) {
        var n = pair.split('=')[0].trim();
        if (n) cookieNames.push(n);
      });
    } catch (e) { /* cookies unreadable on this page */ }

    var domSelectorsPresent = [];
    if (typeof doc.querySelector === 'function') {
      Object.keys(selectorNames).forEach(function (sel) {
        try {
          if (doc.querySelector(sel)) domSelectorsPresent.push(sel);
        } catch (e) { /* invalid selector in the dataset — skip it, never break the audit */ }
      });
    }

    return {
      globalsPresent: globalsPresent,
      globalValues: globalValues,
      srcs: srcs,
      resourceUrls: resourceUrls,
      meta: meta,
      cookieNames: uniq(cookieNames),
      domSelectorsPresent: domSelectorsPresent
    };
  }

  /* ---------- v3 Wave 2 page collectors (additive) ----------
   * Three more honest browser-side signals, all guarded: any failure
   * degrades to the empty form, never a failed audit.
   *   jsonLd           — Product structured data: which fields EXIST.
   *                      Values are never copied out, only presence.
   *   dataLayerLog     — a snapshot of the dataLayer's shape (event
   *                      names + whether ecommerce rode along).
   *   adBlockSuspected — a bait-element probe: if the user's own browser
   *                      is hiding ad-class elements, some tags may be
   *                      invisible to this audit and the UI must say so. */

  function collectJsonLd(doc) {
    var out = { types: [], entries: [] };
    try {
      var els = doc.getElementsByTagName('script');
      var typesSeen = {}, blocks = 0;
      function noteType(t) {
        if (typeof t === 'string' && t && !typesSeen[t]) {
          typesSeen[t] = true;
          if (out.types.length < 20) out.types.push(t);
        }
      }
      function visit(node) {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { node.forEach(visit); return; }
        var t = node['@type'];
        if (Array.isArray(t)) t.forEach(noteType);
        else noteType(t);
        var isProduct = t === 'Product' || (Array.isArray(t) && t.indexOf('Product') >= 0);
        if (isProduct) {
          var offers = node.offers;
          var first = Array.isArray(offers) ? offers[0] : offers;
          var hasOffers = !!(first && typeof first === 'object');
          out.entries.push({
            type: 'Product',
            has: {
              name: !!node.name,
              offers: hasOffers,
              price: !!(hasOffers && first.price !== undefined && first.price !== null),
              priceCurrency: !!(hasOffers && !!first.priceCurrency),
              availability: !!(hasOffers && !!first.availability)
            }
          });
        }
        if (Array.isArray(node['@graph'])) node['@graph'].forEach(visit);
      }
      for (var i = 0; i < els.length && blocks < 10; i++) {
        var el = els[i];
        if (!el) continue;
        var type = '';
        try {
          type = (typeof el.getAttribute === 'function' && el.getAttribute('type')) || el.type || '';
        } catch (e) { type = ''; }
        if (String(type).toLowerCase() !== 'application/ld+json') continue;
        blocks++;
        var text = '';
        try { text = el.textContent || el.innerText || ''; } catch (e) { text = ''; }
        if (!text) continue;
        try { visit(JSON.parse(text)); } catch (e) { /* malformed JSON-LD — skip the block */ }
      }
    } catch (e) { /* structured data unreadable on this page */ }
    return out;
  }

  function collectDataLayerLog(win) {
    var out = [];
    try {
      var dl = win.dataLayer;
      if (!Array.isArray(dl)) return out;
      for (var i = 0; i < dl.length && out.length < 100; i++) {
        var entry = dl[i], name = null, hasEc = false;
        try {
          if (entry && typeof entry === 'object' && !Array.isArray(entry) &&
              Object.prototype.toString.call(entry) !== '[object Arguments]') {
            if (entry.event) name = String(entry.event);
            hasEc = !!entry.ecommerce;
          } else {
            var a = toArray(entry);
            if (a[0] === 'event' && a[1]) name = String(a[1]);
          }
        } catch (e) { /* one unreadable entry must not lose the rest */ }
        out.push({ event: name, ecommerce: hasEc });
      }
    } catch (e) { /* dataLayer unreadable */ }
    return out;
  }

  function adBlockCheck(win, doc) {
    try {
      if (!doc || typeof doc.createElement !== 'function' ||
          !doc.body || typeof doc.body.appendChild !== 'function') return null;
      var el = doc.createElement('div');
      el.className = 'adsbygoogle ad-banner ads textads';
      try {
        el.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;';
      } catch (e) { /* style is cosmetic for the probe */ }
      doc.body.appendChild(el);
      var blocked = false;
      try {
        var cs = null;
        if (typeof win.getComputedStyle === 'function') {
          try { cs = win.getComputedStyle(el); } catch (e) { cs = null; }
        }
        var display = cs ? cs.display : (el.style && el.style.display);
        var visibility = cs ? cs.visibility : (el.style && el.style.visibility);
        blocked = el.offsetHeight === 0 || display === 'none' || visibility === 'hidden';
      } finally {
        try {
          if (el.parentNode && typeof el.parentNode.removeChild === 'function') {
            el.parentNode.removeChild(el);
          } else if (typeof doc.body.removeChild === 'function') {
            doc.body.removeChild(el);
          }
        } catch (e) { /* bait cleanup is best-effort */ }
      }
      return blocked;
    } catch (e) {
      return null;
    }
  }

  /* ---------- the audit ---------- */

  function audit(win, doc) {
    win = win || {};
    doc = doc || {};
    if (!S || !S.SIGNATURES) {
      return { error: 'Signature library (signatures.js) was not loaded before detector.js.' };
    }
    var srcs = scriptSrcs(doc);
    var resources = resourceEntries(win);
    var resourceUrls = resources.map(function (r) { return r.name; });

    /* Which globals exist at all (checked once, against every signature). */
    var globalNames = {};
    S.SIGNATURES.forEach(function (sig) {
      (sig.globals || []).forEach(function (g) { globalNames[g] = true; });
    });
    var globalsPresent = Object.keys(globalNames).filter(function (g) {
      try { return typeof win[g] !== 'undefined'; } catch (e) { return false; }
    });
    var ctx = { globalsPresent: globalsPresent, srcs: srcs, resourceUrls: resourceUrls };

    var googleContainers = [];
    var eventParams = [];
    var tags = S.SIGNATURES.map(function (sig) {
      var m = S.matchSignature(sig, ctx);
      var ex = null;
      if (EXTRACTORS[sig.id]) {
        try { ex = EXTRACTORS[sig.id](win, srcs, resourceUrls); } catch (e) { ex = null; }
      }
      if (ex && ex.paramsList) {
        ex.paramsList.forEach(function (p) {
          eventParams.push({ sigId: sig.id, event: p.event, params: p.params });
        });
      }
      var groups = ex && ex.groups ? ex.groups.map(function (g) {
        return { label: g.label, ids: (g.ids || []).slice() };
      }) : [];
      var ids = ex && ex.ids ? ex.ids.slice() : [];
      var known = {};
      groups.forEach(function (g) { g.ids.forEach(function (id) { known[id] = true; }); });
      ids.forEach(function (id) { known[id] = true; });
      var extraUrlIds = m.urlIds.filter(function (id) { return !known[id]; });
      if (extraUrlIds.length > 0) groups.push({ label: 'ID', ids: extraUrlIds });
      ids = uniq(ids.concat(m.urlIds));
      var found = m.any || ids.length > 0;
      if (sig.id === 'google' && ex && ex.containers) googleContainers = ex.containers;
      /* v3.1 (additive — no existing field changes): the DOM loader
       * scripts that matched this signature, with the same predicate
       * matchSignature used for signals.script. The boolean says THAT a
       * loader is in the page; scriptUrls says WHICH, so the quality
       * layer's "present but blocked" evidence can name the loader it
       * actually saw instead of describing it. Capped like every other
       * audit field. */
      var scriptUrls = srcs.filter(function (s) {
        return (sig.scriptPatterns || []).some(function (pat) { return s.indexOf(pat) >= 0; });
      }).slice(0, 5).map(function (s) { return s.length > 300 ? s.slice(0, 300) : s; });
      var tag = {
        id: sig.id, name: sig.name, category: sig.category, identifier: sig.identifier,
        found: found,
        signals: { global: m.global, script: m.script, network: m.network },
        scriptUrls: scriptUrls,
        groups: groups, ids: ids,
        events: ex && ex.events ? ex.events : [],
        warnings: ex && ex.warnings ? ex.warnings : (found ? warningsForIds(ids) : []),
        eventCapable: (sig.eventSources || []).length > 0
      };
      if (sig.id === 'google') tag.containers = googleContainers;
      return tag;
    });

    /* v1-compatible channel view: the core seven, in v1 order and shape. */
    var byId = {};
    tags.forEach(function (t) { byId[t.id] = t; });
    var channels = S.CORE_IDS.map(function (id) {
      var t = byId[id];
      var ch = {
        key: t.id, name: t.name, identifier: t.identifier,
        found: t.found, groups: t.groups, ids: t.ids,
        events: t.events, warnings: t.warnings, signals: t.signals
      };
      if (id === 'google') ch.containers = t.containers || [];
      return ch;
    });
    var coreFound = channels.filter(function (c) { return c.found; }).length;
    var tagsFound = tags.filter(function (t) { return t.found; }).length;

    var containers = googleContainers.concat(srcParams(srcs, /gtm\.js\?id=(GTM-[A-Z0-9]+)/i));

    /* Profiler signals (v3): only when stack-data.js was injected first.
     * Any failure here degrades to stackCtx: null — never a failed audit. */
    var stackCtx = null;
    var stackData = global.SyncOpsStackData || null;
    if (stackData && stackData.STACK) {
      try { stackCtx = collectStackCtx(win, doc, stackData, srcs, resourceUrls); }
      catch (e) { stackCtx = null; }
    }

    var loc = win.location || {};
    return {
      host: loc.hostname || '',
      url: loc.href || '',
      auditedAt: new Date().toISOString(),
      coverage: { found: coreFound, total: channels.length },
      channels: channels,
      tagCoverage: { found: tagsFound, total: tags.length },
      tags: tags,
      gtm: {
        containers: uniq(containers),
        dataLayerPresent: Array.isArray(win.dataLayer)
      },
      eventParams: eventParams,
      gaRequests: gaCollectUrls(resourceUrls),
      jsonLd: collectJsonLd(doc),
      dataLayerLog: collectDataLayerLog(win),
      adBlockSuspected: adBlockCheck(win, doc),
      stackCtx: stackCtx,
      unidentified: unidentifiedScripts(win, srcs, resources),
      limitations: [
        'Server-side Conversions API traffic cannot be seen from a browser.',
        'Pixels inside cross-origin iframes are not visible to this audit.',
        'Only events fired on this page before you clicked Audit are listed.',
        'Events are those observed during this visit; pages or steps not visited are not audited.'
      ]
    };
  }

  var api = { audit: audit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.SyncOpsPixelAuditor = api;

  /* When injected / registered into a real page, run immediately, stash the
   * result for the popup, and post it for the walk bridge (if recording). */
  if (global.document && typeof global.document.getElementsByTagName === 'function' && global.location) {
    try {
      var result = audit(global, global.document);
      global.__SYNCOPS_AUDIT_RESULT__ = result;
      if (typeof global.postMessage === 'function') {
        try {
          var origin = (global.location.origin && global.location.origin !== 'null')
            ? global.location.origin : '*';
          global.postMessage({ __syncopsAudit: true, result: result }, origin);
        } catch (e) { /* no bridge listening — fine */ }
      }
    } catch (e) {
      global.__SYNCOPS_AUDIT_RESULT__ = { error: String(e && e.message ? e.message : e) };
    }
  }
})(typeof window !== 'undefined' ? window : this);
