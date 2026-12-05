/*
 * Pixel Lens by SyncOps — funnel-walk bridge (v2).
 *
 * Registered as an ISOLATED-world content script for ONE domain, only while
 * a funnel walk is recording (see popup.js). The detector runs in the MAIN
 * world — where the page's pixel globals live — but main-world scripts have
 * no chrome.* APIs, so the detector posts its result with window.postMessage
 * and this bridge relays it into chrome.storage.session.
 *
 * Safety: a message is accepted only if
 *   - it carries our marker and a result object,
 *   - it comes from this window with this page's own origin,
 *   - a walk is active in session storage, and
 *   - this page's hostname is one of the walk's approved hosts.
 * A page can therefore only add audit entries about ITSELF, and only while
 * the user is recording a walk on its domain.
 *
 * Stored page record (compact — session storage only, gone when the
 * browser closes):
 *   { url, host, auditedAt,
 *     platforms: [{ id, name, category, eventCapable, ids, events }],
 *     gtm: [containerIds], unidentified: [hosts],
 *     checkoutSandbox: true when the page is a Shopify checkout /
 *     thank-you page (Web Pixels sandbox — pixels unobservable) }
 */
(function () {
  'use strict';
  if (window.__syncopsWalkBridge) return;
  window.__syncopsWalkBridge = true;

  /* A Shopify checkout / thank-you page is a Web Pixels sandbox: its
   * pixels run in an iframe no MAIN-world audit can see, so the page
   * must not feed the walk matrix as a page where tags are "missing".
   * Detected from the raw result (checkout URL + Shopify evidence)
   * without the quality engine — this bridge runs in the page and
   * cannot load it. */
  function isCheckoutSandbox(result) {
    var url = String((result && result.url) || location.href);
    if (url.indexOf('/checkouts/') < 0 && url.indexOf('checkout.shopify.com') < 0) return false;
    var ctx = (result && result.stackCtx) || {};
    if ((ctx.globalsPresent || []).indexOf('Shopify') >= 0) return true;
    var urls = (ctx.srcs || []).concat(ctx.resourceUrls || []);
    for (var i = 0; i < urls.length; i++) {
      var u = String(urls[i]);
      if (u.indexOf('web-pixels') >= 0 || u.indexOf('shopify.web.pixels') >= 0) return true;
    }
    return false;
  }

  function compactPage(result) {
    var platforms = (result.tags || []).filter(function (t) { return t.found; }).map(function (t) {
      return {
        id: t.id, name: t.name, category: t.category,
        eventCapable: !!t.eventCapable,
        ids: t.ids || [], events: t.events || []
      };
    });
    return {
      url: result.url || location.href,
      host: result.host || location.hostname,
      auditedAt: result.auditedAt || new Date().toISOString(),
      platforms: platforms,
      gtm: (result.gtm && result.gtm.containers) || [],
      unidentified: result.unidentified || [],
      checkoutSandbox: isCheckoutSandbox(result)
    };
  }

  window.addEventListener('message', function (event) {
    try {
      if (event.source !== window) return;
      if (event.origin && event.origin !== 'null' && event.origin !== location.origin) return;
      var data = event.data;
      if (!data || data.__syncopsAudit !== true || !data.result || data.result.error) return;
      if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.session) return;

      chrome.storage.session.get(['syncopsWalk'], function (items) {
        try {
          var walk = items && items.syncopsWalk;
          if (!walk || !walk.active) return;
          if ((walk.hosts || []).indexOf(location.hostname) < 0) return;

          var page = compactPage(data.result);
          var pages = Array.isArray(walk.pages) ? walk.pages : [];
          /* A reload or re-audit of the same URL replaces, never duplicates. */
          if (pages.length > 0 && pages[pages.length - 1].url === page.url) {
            pages[pages.length - 1] = page;
          } else {
            pages.push(page);
          }
          walk.pages = pages;
          walk.lastPageAt = page.auditedAt;
          chrome.storage.session.set({ syncopsWalk: walk });
        } catch (e) { /* a bad page record must never break the page */ }
      });
    } catch (e) { /* never throw into the host page */ }
  });
})();
