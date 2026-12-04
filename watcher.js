/*
 * SyncOps Pixel Auditor — live event watcher (v3, MAIN world).
 *
 * Injected on demand when the user starts "Watch live events". The audit
 * is a snapshot of page load; most tracking bugs live in the moments
 * AFTER it — the add-to-cart click, the mini-cart, the coupon field.
 * This watcher keeps listening while the user uses the page and posts
 * each observed event to the bridge (watch-bridge.js) as it fires.
 *
 * What crosses the bridge: event NAMES only, with a source label and a
 * timestamp. Never the payload a call carried, never an identifier,
 * never anything typed into the page.
 *
 * How it listens:
 *   - the page's dataLayer array gets its own push method wrapped, so a
 *     push is seen the moment it happens (object pushes are reported as
 *     'dataLayer'; gtag-style argument pushes as 'gtag');
 *   - a 500 ms poll catches everything else: dataLayer growth the wrap
 *     missed (the array can be created or replaced after injection) and
 *     the Meta (fbq) and TikTok (ttq) queues.
 *
 * It stops on its own: when window.__syncopsWatchStop is set true, after
 * 10 minutes, or after 300 events — whichever comes first. Injecting it
 * twice is a no-op. No network calls; the only output is postMessage to
 * this page's own origin.
 */
(function (global) {
  'use strict';
  if (global.__syncopsWatching) return;
  global.__syncopsWatching = true;

  var STARTED = Date.now();
  var LIFE_MS = 10 * 60 * 1000;
  var MAX_EVENTS = 300;
  var posted = 0;

  function stopped() {
    return global.__syncopsWatchStop === true ||
      (Date.now() - STARTED) > LIFE_MS ||
      posted >= MAX_EVENTS;
  }

  function post(source, name) {
    if (stopped()) return;
    if (typeof name !== 'string' || name === '') return;
    posted++;
    try {
      var origin = (global.location && global.location.origin &&
        global.location.origin !== 'null') ? global.location.origin : '*';
      global.postMessage({
        __syncopsLive: true,
        ev: { source: source, event: name.slice(0, 80), t: Date.now() }
      }, origin);
    } catch (e) { /* no bridge listening — fine */ }
  }

  function toArgs(entry) {
    try { return Array.prototype.slice.call(entry); } catch (e) { return null; }
  }
  function isPlainObject(entry) {
    return !!entry && typeof entry === 'object' && !Array.isArray(entry) &&
      Object.prototype.toString.call(entry) !== '[object Arguments]';
  }

  /* ---------- dataLayer ---------- */

  var dlSeen = 0;
  function scanDataLayer() {
    var dl;
    try { dl = global.dataLayer; } catch (e) { return; }
    if (!Array.isArray(dl)) return;
    if (dlSeen > dl.length) dlSeen = 0; /* array replaced — start over */
    while (dlSeen < dl.length) {
      var entry = dl[dlSeen++];
      try {
        if (isPlainObject(entry)) {
          if (entry.event) post('dataLayer', String(entry.event));
        } else {
          var a = toArgs(entry);
          if (a && a[0] === 'event' && a[1]) post('gtag', String(a[1]));
        }
      } catch (e) { /* one unreadable entry must not stop the watch */ }
      if (stopped()) return;
    }
  }
  function armDataLayer() {
    var dl;
    try { dl = global.dataLayer; } catch (e) { return; }
    if (!Array.isArray(dl) || dl.__syncopsPushWrapped) return;
    try {
      var original = dl.push;
      dl.push = function () {
        var result = original.apply(dl, arguments);
        scanDataLayer();
        return result;
      };
      dl.__syncopsPushWrapped = true;
    } catch (e) { /* a frozen array still gets polled */ }
  }

  /* ---------- platform queues ---------- */

  var fbqSeen = 0;
  function scanFbq() {
    var q;
    try { q = global.fbq && global.fbq.queue; } catch (e) { return; }
    if (!Array.isArray(q)) return;
    if (fbqSeen > q.length) fbqSeen = 0;
    while (fbqSeen < q.length) {
      var a = toArgs(q[fbqSeen++]);
      try {
        if (!a) continue;
        if ((a[0] === 'track' || a[0] === 'trackCustom') && a[1]) post('fbq', String(a[1]));
        else if (a[0] === 'trackSingle' && a[2]) post('fbq', String(a[2]));
      } catch (e) { /* skip the entry */ }
      if (stopped()) return;
    }
  }

  function scanTtq() {
    var queues = [];
    try {
      var ttq = global.ttq;
      if (ttq && ttq.queue) queues.push(ttq.queue);
      if (ttq && ttq._i) {
        Object.keys(ttq._i).forEach(function (k) {
          var inst = ttq._i[k];
          if (inst && (inst.queue || inst._q)) queues.push(inst.queue || inst._q);
        });
      }
    } catch (e) { return; }
    queues.forEach(function (q) {
      if (!Array.isArray(q)) return;
      /* Per-instance queues share the one cursor pragmatically: queues
       * here only ever grow, and a re-scan from a stale cursor would
       * double-post — so each queue is scanned from its own marker. */
      var seen = q.__syncopsSeen || 0;
      if (seen > q.length) seen = 0;
      while (seen < q.length) {
        var a = toArgs(q[seen++]);
        try {
          if (a && a[0] === 'track' && a[1]) post('ttq', String(a[1]));
        } catch (e) { /* skip the entry */ }
        if (stopped()) break;
      }
      try { q.__syncopsSeen = seen; } catch (e) { /* frozen queue — poll keeps the main cursor */ }
    });
  }

  /* ---------- go ---------- */

  armDataLayer();
  scanDataLayer();
  scanFbq();
  scanTtq();

  var timer = setInterval(function () {
    if (stopped()) { clearInterval(timer); return; }
    armDataLayer();
    scanDataLayer();
    scanFbq();
    scanTtq();
  }, 500);
})(typeof window !== 'undefined' ? window : this);
