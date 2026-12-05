/*
 * Pixel Lens by SyncOps — live-watch bridge (v3).
 *
 * Registered as an ISOLATED-world content script while the user is
 * watching live events. watcher.js runs in the MAIN world — where the
 * pixel queues live — but main-world scripts have no chrome.* APIs, so
 * the watcher posts each observed event with window.postMessage and this
 * bridge relays it into chrome.storage.session.
 *
 * Safety mirrors walk-bridge.js: a message is accepted only if
 *   - it carries our marker and a well-formed event record,
 *   - it comes from this window with this page's own origin,
 *   - the source is one of the four known queue sources,
 *   - the event name is a string of at most 80 characters, and
 *   - the timestamp is a finite number.
 * A page can therefore only report event NAMES about itself, and only
 * while the user is watching.
 *
 * Stored list (session storage only, gone when the browser closes):
 *   pa_live_events: [{ source, event, t }] — capped at 300, oldest
 *   dropped first.
 */
(function () {
  'use strict';
  if (window.__syncopsWatchBridge) return;
  window.__syncopsWatchBridge = true;

  var SOURCES = { dataLayer: true, fbq: true, ttq: true, gtag: true };
  var MAX_KEPT = 300;

  window.addEventListener('message', function (event) {
    try {
      if (event.source !== window) return;
      if (event.origin && event.origin !== 'null' && event.origin !== location.origin) return;
      var data = event.data;
      if (!data || data.__syncopsLive !== true || !data.ev) return;
      var ev = data.ev;
      if (!SOURCES[ev.source]) return;
      if (typeof ev.event !== 'string' || ev.event.length === 0 || ev.event.length > 80) return;
      if (typeof ev.t !== 'number' || !isFinite(ev.t)) return;
      if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.session) return;

      chrome.storage.session.get(['pa_live_events'], function (items) {
        try {
          var list = (items && Array.isArray(items.pa_live_events)) ? items.pa_live_events : [];
          list.push({ source: ev.source, event: ev.event, t: ev.t });
          while (list.length > MAX_KEPT) list.shift();
          chrome.storage.session.set({ pa_live_events: list });
        } catch (e) { /* a bad event must never break the page */ }
      });
    } catch (e) { /* never throw into the host page */ }
  });
})();
