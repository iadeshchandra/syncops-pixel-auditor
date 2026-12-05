/*
 * Pixel Lens by SyncOps — signature library (v2).
 *
 * Detection in v2 is data-driven: every tag we know how to recognise is a
 * signature in the table below. A signature is only admitted if it is
 * detectable by at least one REAL signal — a page global the library sets,
 * a script URL it loads from, or a network endpoint it fires to (seen in the
 * page's own resource log). No decorative entries.
 *
 * Signature shape:
 *   id            stable key (also used by detector.js extractors)
 *   name          display name
 *   category      'Ad platform' | 'Analytics' | 'Tag manager' |
 *                 'Experience & CRM' | 'Consent' | 'Chat'
 *   identifier    the page-side handle a human would recognise (fbq, ttq…)
 *   globals       window globals whose presence is a signal
 *   scriptPatterns  substrings matched against <script src> URLs
 *   resourceHosts entries matched against resource-log URLs (see
 *                 matchResourceEntry for the exact rules):
 *                   'host'        → hostname equals or is a subdomain of it
 *                   'host/path'   → hostname+path starts with it
 *                   'file.php'    → URL path basename equals it (self-hosted
 *                                   endpoints such as Matomo's matomo.php)
 *   idPatterns    regex source strings; group 1 is an ID. Patterns carry
 *                 their own host context so a stray "id=" elsewhere on the
 *                 page can never be attributed to the wrong platform.
 *   eventSources  extractor keys in detector.js that can read this tag's
 *                 observed events ([] = presence/IDs only — we never guess
 *                 events for a tag whose queue we cannot read)
 *   globalNeedsCorroboration  when true, the global alone is too generic to
 *                 count (Segment's window.analytics): a script or network
 *                 signal must agree.
 *
 * Pure data + pure matchers: no DOM, no chrome APIs, no network. Loaded
 * before detector.js in the page (injection + content script) and required
 * directly by test/run-checks.mjs.
 */
(function (global) {
  'use strict';

  var SIGNATURES = [
    /* ---------------- Ad platforms ---------------- */
    {
      id: 'meta', name: 'Meta', category: 'Ad platform', identifier: 'fbq',
      globals: ['fbq', '_fbq'],
      scriptPatterns: ['connect.facebook.net', 'fbevents.js'],
      resourceHosts: ['facebook.com/tr', 'connect.facebook.net'],
      idPatterns: ['facebook\\.com/tr\\?id=(\\d+)'],
      eventSources: ['fbq']
    },
    {
      id: 'google', name: 'Google Ads & GA4', category: 'Ad platform', identifier: 'gtag',
      globals: ['gtag', 'google_tag_manager'],
      scriptPatterns: ['googletagmanager.com/gtag', 'google-analytics.com'],
      resourceHosts: ['google-analytics.com/g/collect', 'www.google-analytics.com',
        'region1.google-analytics.com', 'googleadservices.com',
        'www.googleadservices.com/pagead', 'google.com/measurement'],
      idPatterns: ['gtag/js\\?id=(G-[A-Z0-9]+)', 'gtag/js\\?id=(AW-[0-9]+)'],
      eventSources: ['datalayer']
    },
    {
      id: 'tiktok', name: 'TikTok', category: 'Ad platform', identifier: 'ttq',
      globals: ['ttq'],
      scriptPatterns: ['analytics.tiktok.com'],
      resourceHosts: ['analytics.tiktok.com'],
      idPatterns: ['sdkid=([A-Za-z0-9]+)'],
      eventSources: ['ttq']
    },
    {
      id: 'pinterest', name: 'Pinterest', category: 'Ad platform', identifier: 'pintrk',
      globals: ['pintrk'],
      scriptPatterns: ['s.pinimg.com/ct', 'ct/core.js'],
      resourceHosts: ['ct.pinterest.com', 's.pinimg.com'],
      idPatterns: [],
      eventSources: ['pintrk']
    },
    {
      id: 'snapchat', name: 'Snapchat', category: 'Ad platform', identifier: 'snaptr',
      globals: ['snaptr'],
      scriptPatterns: ['sc-static.net/scevent', 'scevent.min.js'],
      resourceHosts: ['tr.snapchat.com'],
      idPatterns: [],
      eventSources: ['snaptr']
    },
    {
      id: 'reddit', name: 'Reddit', category: 'Ad platform', identifier: 'rdt',
      globals: ['rdt'],
      scriptPatterns: ['redditstatic.com/ads/pixel', 'www.redditstatic.com'],
      resourceHosts: ['alb.reddit.com'],
      idPatterns: [],
      eventSources: ['rdt']
    },
    {
      id: 'bing', name: 'Bing UET', category: 'Ad platform', identifier: 'uetq',
      globals: ['uetq'],
      scriptPatterns: ['bat.bing.com'],
      resourceHosts: ['bat.bing.com'],
      idPatterns: ['bat\\.js\\?ti=([0-9]+)'],
      eventSources: ['uetq']
    },
    {
      id: 'twitter', name: 'X (Twitter)', category: 'Ad platform', identifier: 'twq',
      globals: ['twq'],
      scriptPatterns: ['static.ads-twitter.com'],
      resourceHosts: ['analytics.twitter.com', 'static.ads-twitter.com', 't.co/i/adsct'],
      idPatterns: [],
      eventSources: ['twq'] /* IDs from config calls; X event IDs are opaque, never mapped */
    },
    {
      id: 'linkedin', name: 'LinkedIn Insight', category: 'Ad platform', identifier: 'lintrk',
      globals: ['_linkedin_data_partner_ids', 'lintrk'],
      scriptPatterns: ['snap.licdn.com'],
      resourceHosts: ['px.ads.linkedin.com'],
      idPatterns: ['px\\.ads\\.linkedin\\.com[^\\s]*[?&]pid=([0-9]+)'],
      eventSources: ['linkedin'] /* partner IDs; conversion IDs are not funnel events */
    },
    {
      id: 'quora', name: 'Quora Pixel', category: 'Ad platform', identifier: 'qp',
      globals: ['qp'],
      scriptPatterns: ['a.quora.com/qevents.js'],
      resourceHosts: ['q.quora.com', 'a.quora.com'],
      idPatterns: [],
      eventSources: []
    },
    {
      id: 'taboola', name: 'Taboola', category: 'Ad platform', identifier: '_tfa',
      globals: ['_tfa'],
      scriptPatterns: ['cdn.taboola.com/libtrc', 'trc.taboola.com'],
      resourceHosts: ['trc.taboola.com'],
      idPatterns: [],
      eventSources: []
    },
    {
      id: 'outbrain', name: 'Outbrain', category: 'Ad platform', identifier: 'obApi',
      globals: ['obApi'],
      scriptPatterns: ['widgets.outbrain.com', 'amplifypixel.outbrain.com'],
      resourceHosts: ['amplifypixel.outbrain.com', 'log.outbrain.com'],
      idPatterns: [],
      eventSources: []
    },
    {
      id: 'criteo', name: 'Criteo', category: 'Ad platform', identifier: 'criteo_q',
      globals: ['criteo_q'],
      scriptPatterns: ['static.criteo.net'],
      resourceHosts: ['static.criteo.net', 'sslwidget.criteo.com', 'beacon.criteo.com'],
      idPatterns: [],
      eventSources: []
    },
    {
      id: 'amazonads', name: 'Amazon Ads', category: 'Ad platform', identifier: 'amazon-adsystem',
      globals: [],
      scriptPatterns: ['s.amazon-adsystem.com'],
      resourceHosts: ['fls-na.amazon.com', 's.amazon-adsystem.com', 'aax.amazon-adsystem.com'],
      idPatterns: [],
      eventSources: []
    },

    /* ---------------- Analytics ---------------- */
    {
      id: 'segment', name: 'Segment', category: 'Analytics', identifier: 'analytics',
      globals: ['analytics'],
      scriptPatterns: ['cdn.segment.com/analytics.js'],
      resourceHosts: ['api.segment.io', 'cdn.segment.com'],
      idPatterns: [],
      eventSources: ['segment'],
      globalNeedsCorroboration: true
    },
    {
      id: 'adobe', name: 'Adobe Analytics / Launch', category: 'Analytics', identifier: '_satellite',
      globals: ['_satellite'],
      scriptPatterns: ['assets.adobedtm.com'],
      resourceHosts: ['assets.adobedtm.com', 'omtrdc.net'],
      idPatterns: [],
      eventSources: []
    },
    {
      id: 'matomo', name: 'Matomo', category: 'Analytics', identifier: '_paq',
      globals: ['_paq', 'Matomo', 'Piwik'],
      scriptPatterns: ['matomo.js', 'piwik.js'],
      resourceHosts: ['matomo.php', 'piwik.php'],
      idPatterns: [],
      eventSources: ['paq']
    },
    {
      id: 'plausible', name: 'Plausible', category: 'Analytics', identifier: 'plausible',
      globals: ['plausible'],
      scriptPatterns: ['plausible.io/js', 'plausible.js'],
      resourceHosts: ['plausible.io/api/event'],
      idPatterns: [],
      eventSources: ['plausible']
    },
    {
      id: 'mixpanel', name: 'Mixpanel', category: 'Analytics', identifier: 'mixpanel',
      globals: ['mixpanel'],
      scriptPatterns: ['cdn.mxpnl.com'],
      resourceHosts: ['api.mixpanel.com', 'api-js.mixpanel.com'],
      idPatterns: [],
      eventSources: []
    },
    {
      id: 'amplitude', name: 'Amplitude', category: 'Analytics', identifier: 'amplitude',
      globals: ['amplitude'],
      scriptPatterns: ['cdn.amplitude.com'],
      resourceHosts: ['api.amplitude.com', 'api2.amplitude.com'],
      idPatterns: [],
      eventSources: []
    },
    {
      id: 'heap', name: 'Heap', category: 'Analytics', identifier: 'heap',
      globals: ['heap'],
      scriptPatterns: ['cdn.heapanalytics.com'],
      resourceHosts: ['heapanalytics.com'],
      idPatterns: ['heap-(\\d+)\\.js'],
      eventSources: []
    },

    /* ---------------- Tag managers ---------------- */
    {
      id: 'tealium', name: 'Tealium', category: 'Tag manager', identifier: 'utag',
      globals: ['utag'],
      scriptPatterns: ['tags.tiqcdn.com/utag'],
      resourceHosts: ['tags.tiqcdn.com'],
      idPatterns: ['tags\\.tiqcdn\\.com/utag/([^/]+)/'],
      eventSources: []
    },

    /* ---------------- Experience & CRM ---------------- */
    {
      id: 'klaviyo', name: 'Klaviyo', category: 'Experience & CRM', identifier: '_learnq',
      globals: ['_learnq', 'klaviyo'],
      scriptPatterns: ['static.klaviyo.com', 'static-tracking.klaviyo.com'],
      resourceHosts: ['a.klaviyo.com', 'static.klaviyo.com'],
      idPatterns: ['klaviyo\\.js\\?company_id=([A-Za-z0-9]+)'],
      eventSources: ['learnq']
    },
    {
      id: 'clarity', name: 'Microsoft Clarity', category: 'Experience & CRM', identifier: 'clarity',
      globals: ['clarity'],
      scriptPatterns: ['clarity.ms/tag', 'www.clarity.ms'],
      resourceHosts: ['clarity.ms'],
      idPatterns: ['clarity\\.ms/tag/([a-z0-9]+)'],
      eventSources: []
    },
    {
      id: 'hotjar', name: 'Hotjar', category: 'Experience & CRM', identifier: 'hj',
      globals: ['hj', '_hjSettings'],
      scriptPatterns: ['static.hotjar.com'],
      resourceHosts: ['static.hotjar.com', 'in.hotjar.io'],
      idPatterns: [],
      eventSources: ['hotjar'] /* site ID from _hjSettings; no events */
    },
    {
      id: 'fullstory', name: 'FullStory', category: 'Experience & CRM', identifier: 'FS',
      globals: ['FS'],
      scriptPatterns: ['edge.fullstory.com', 'rs.fullstory.com'],
      resourceHosts: ['edge.fullstory.com', 'rs.fullstory.com'],
      idPatterns: [],
      eventSources: []
    },
    {
      id: 'hubspot', name: 'HubSpot', category: 'Experience & CRM', identifier: '_hsq',
      globals: ['_hsq'],
      scriptPatterns: ['js.hs-scripts.com', 'js.hsforms.net'],
      resourceHosts: ['js.hs-scripts.com', 'track.hubspot.com'],
      idPatterns: ['js\\.hs-scripts\\.com/(\\d+)\\.js'],
      eventSources: []
    },

    /* ---------------- Consent ---------------- */
    {
      id: 'onetrust', name: 'OneTrust', category: 'Consent', identifier: 'OneTrust',
      globals: ['OneTrust', 'Optanon'],
      scriptPatterns: ['cdn.cookielaw.org'],
      resourceHosts: ['cdn.cookielaw.org', 'geolocation.onetrust.com'],
      idPatterns: [],
      eventSources: []
    },
    {
      id: 'cookiebot', name: 'Cookiebot', category: 'Consent', identifier: 'Cookiebot',
      globals: ['Cookiebot'],
      scriptPatterns: ['consent.cookiebot.com'],
      resourceHosts: ['consent.cookiebot.com', 'consentcdn.cookiebot.com'],
      idPatterns: [],
      eventSources: []
    },
    {
      id: 'usercentrics', name: 'Usercentrics', category: 'Consent', identifier: 'UC_UI',
      globals: ['UC_UI', 'usercentrics'],
      scriptPatterns: ['app.usercentrics.eu'],
      resourceHosts: ['app.usercentrics.eu'],
      idPatterns: [],
      eventSources: []
    },

    /* ---------------- Chat ---------------- */
    {
      id: 'tawk', name: 'Tawk.to', category: 'Chat', identifier: 'Tawk_API',
      globals: ['Tawk_API'],
      scriptPatterns: ['embed.tawk.to'],
      resourceHosts: ['embed.tawk.to', 'va.tawk.to'],
      idPatterns: ['embed\\.tawk\\.to/([a-f0-9]+)'],
      eventSources: []
    },
    {
      id: 'intercom', name: 'Intercom', category: 'Chat', identifier: 'Intercom',
      globals: ['Intercom'],
      scriptPatterns: ['widget.intercom.io'],
      resourceHosts: ['widget.intercom.io', 'api-iam.intercom.io'],
      idPatterns: ['widget\\.intercom\\.io/widget/([a-z0-9]+)'],
      eventSources: []
    },
    {
      id: 'crisp', name: 'Crisp', category: 'Chat', identifier: '$crisp',
      globals: ['$crisp'],
      scriptPatterns: ['client.crisp.chat'],
      resourceHosts: ['client.crisp.chat'],
      idPatterns: [],
      eventSources: []
    }
  ];

  /* The v1 seven, in v1 order — the headline coverage and NOT FOUND list
   * still speak in these terms. */
  var CORE_IDS = ['meta', 'google', 'tiktok', 'pinterest', 'snapchat', 'reddit', 'bing'];

  /* ---------- URL helpers (pure) ---------- */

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
   *   'host'       → hostname equals the entry or is a subdomain of it
   *   'host/path'  → hostname equals the entry's host or is a subdomain of
   *                  it (www.facebook.com serves facebook.com/tr), and the
   *                  path equals the entry's path or continues below it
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

  function matchResourceHosts(url, entries) {
    return (entries || []).some(function (e) { return matchResourceEntry(url, e); });
  }

  /*
   * The pure matcher. ctx = {
   *   globalsPresent: [names of window globals that exist],
   *   srcs:           [script src URLs],
   *   resourceUrls:   [resource-log URLs]
   * }
   * Returns { global, script, network, any, urlIds } — which signals fired,
   * and the IDs the signature's idPatterns pulled out of the URLs.
   */
  function matchSignature(sig, ctx) {
    ctx = ctx || {};
    var globalsPresent = ctx.globalsPresent || [];
    var srcs = ctx.srcs || [];
    var resourceUrls = ctx.resourceUrls || [];

    var globalHit = (sig.globals || []).some(function (g) {
      return globalsPresent.indexOf(g) >= 0;
    });
    if (sig.globalNeedsCorroboration && globalHit &&
        !(sig.scriptPatterns || []).length && !(sig.resourceHosts || []).length) {
      globalHit = false; /* unreachable with shipped data; kept as a guard */
    }
    var scriptHit = (sig.scriptPatterns || []).some(function (pat) {
      return srcs.some(function (s) { return s.indexOf(pat) >= 0; });
    });
    var networkHit = (sig.resourceHosts || []).some(function (entry) {
      return resourceUrls.some(function (u) { return matchResourceEntry(u, entry); });
    });
    if (sig.globalNeedsCorroboration && globalHit && !scriptHit && !networkHit) {
      globalHit = false; /* the global alone is too generic to count */
    }

    var urlIds = [];
    (sig.idPatterns || []).forEach(function (src) {
      var re;
      try { re = new RegExp(src); } catch (e) { return; }
      srcs.concat(resourceUrls).forEach(function (u) {
        var m = String(u).match(re);
        if (m && m[1] && urlIds.indexOf(m[1]) < 0) urlIds.push(m[1]);
      });
    });

    return {
      global: globalHit,
      script: scriptHit,
      network: networkHit,
      any: globalHit || scriptHit || networkHit || urlIds.length > 0,
      urlIds: urlIds
    };
  }

  function byId(id) {
    for (var i = 0; i < SIGNATURES.length; i++) {
      if (SIGNATURES[i].id === id) return SIGNATURES[i];
    }
    return null;
  }

  var api = {
    SIGNATURES: SIGNATURES,
    CORE_IDS: CORE_IDS,
    byId: byId,
    parseUrl: parseUrl,
    hostOf: hostOf,
    matchResourceEntry: matchResourceEntry,
    matchResourceHosts: matchResourceHosts,
    matchSignature: matchSignature
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.SyncOpsSignatures = api;
})(typeof window !== 'undefined' ? window : this);
