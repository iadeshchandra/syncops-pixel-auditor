/*
 * Pixel Lens by SyncOps — funnel-walk coverage matrix (v2).
 *
 * Pure functions, shared by popup.js (rendering + copied report) and by
 * test/run-checks.mjs (exact-output checks). No DOM, no chrome APIs.
 *
 * Input: walk pages as stored by walk-bridge.js —
 *   [{ url, host, auditedAt,
 *      platforms: [{ id, name, category, eventCapable, ids: [], events: [] }],
 *      gtm: [containerIds], unidentified: [hosts],
 *      checkoutSandbox: true on Shopify checkout pages }]
 *
 * A page flagged checkoutSandbox is a Shopify Web Pixels sandbox: its
 * pixels run in an iframe no browser audit can see. It is listed
 * among the walked pages (flagged) but contributes nothing to the
 * matrix — it is excluded, never counted as a page where tags are
 * missing. matrix.sandboxPageCount reports how many were excluded.
 *
 * Output matrix: one row per EVENT-CAPABLE platform found on any page of the
 * walk (a platform that can report funnel events — a consent banner or a
 * chat widget has no Purchase event to miss, so it is listed separately in
 * the report under "also found", never as a row of misses). Columns are the
 * nine funnel events; a cell is true when the platform was observed firing
 * that event on at least one visited page. Steps the walk never visited are
 * not audited — the matrix says so wherever it is printed.
 */
(function (global) {
  'use strict';

  var FUNNEL_EVENTS = [
    'PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout',
    'AddPaymentInfo', 'Purchase', 'Lead', 'CompleteRegistration', 'Search'
  ];
  /* Compact column codes for the plain-text table (legend printed with it). */
  var EVENT_CODES = {
    PageView: 'PV', ViewContent: 'VC', AddToCart: 'AC',
    InitiateCheckout: 'IC', AddPaymentInfo: 'AP', Purchase: 'PU',
    Lead: 'LD', CompleteRegistration: 'CR', Search: 'SE'
  };

  function buildMatrix(pages) {
    pages = Array.isArray(pages) ? pages : [];
    var rowsById = {};
    var alsoFoundById = {};
    var pageSummaries = [];
    var sandboxPages = 0;

    pages.forEach(function (page) {
      if (page.checkoutSandbox) {
        /* Shopify Web Pixels sandbox: pixels unobservable, not
         * missing. The page stays in the list, flagged, but feeds
         * nothing into rows / alsoFound / pagesFound. */
        sandboxPages++;
        pageSummaries.push({
          url: page.url,
          auditedAt: page.auditedAt || '',
          platformsFound: [],
          gtm: page.gtm || [],
          unidentified: page.unidentified || [],
          checkoutSandbox: true
        });
        return;
      }
      var foundNames = [];
      (page.platforms || []).forEach(function (p) {
        if (!p || !p.id) return;
        foundNames.push(p.name);
        var bucket = p.eventCapable ? rowsById : alsoFoundById;
        if (!bucket[p.id]) {
          bucket[p.id] = {
            id: p.id, name: p.name, category: p.category || '',
            eventsSeen: {}, pagesFound: {}
          };
          FUNNEL_EVENTS.forEach(function (ev) { bucket[p.id].eventsSeen[ev] = false; });
        }
        var row = bucket[p.id];
        row.pagesFound[page.url] = true;
        (p.events || []).forEach(function (ev) {
          if (row.eventsSeen.hasOwnProperty(ev)) row.eventsSeen[ev] = true;
        });
      });
      pageSummaries.push({
        url: page.url,
        auditedAt: page.auditedAt || '',
        platformsFound: foundNames,
        gtm: page.gtm || [],
        unidentified: page.unidentified || []
      });
    });

    function toRows(map) {
      return Object.keys(map).map(function (id) {
        var r = map[id];
        return {
          id: r.id, name: r.name, category: r.category,
          eventsSeen: r.eventsSeen,
          pagesFound: Object.keys(r.pagesFound).length
        };
      }).sort(function (a, b) {
        if (b.pagesFound !== a.pagesFound) return b.pagesFound - a.pagesFound;
        return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
      });
    }

    return {
      events: FUNNEL_EVENTS.slice(),
      rows: toRows(rowsById),
      alsoFound: toRows(alsoFoundById),
      pages: pageSummaries,
      pageCount: pages.length,
      sandboxPageCount: sandboxPages
    };
  }

  /*
   * The matrix as an aligned plain-text table, for the copied report.
   * Every table line (header + rows) is padded to the same width.
   */
  function formatMatrixText(matrix) {
    var lines = [];
    lines.push('Coverage matrix — platforms × funnel events (✓ = observed during the walk, — = not observed)');
    lines.push('Legend: ' + matrix.events.map(function (ev) {
      return EVENT_CODES[ev] + ' = ' + ev;
    }).join(' · '));

    var nameWidth = 'Platform'.length;
    matrix.rows.forEach(function (r) {
      if (r.name.length > nameWidth) nameWidth = r.name.length;
    });
    var colWidth = 3; /* two-letter code + one space */

    function pad(s, w) {
      s = String(s);
      while (s.length < w) s += ' ';
      return s;
    }
    /* No trimming: header and rows are padded to exactly the same width
     * (the last column keeps its padding) so the table is truly aligned. */
    var header = pad('Platform', nameWidth) + ' ' + matrix.events.map(function (ev) {
      return pad(EVENT_CODES[ev], colWidth);
    }).join('');
    lines.push(header);
    matrix.rows.forEach(function (r) {
      var line = pad(r.name, nameWidth) + ' ' + matrix.events.map(function (ev) {
        return pad(r.eventsSeen[ev] ? '✓' : '—', colWidth);
      }).join('');
      lines.push(line);
    });
    if (matrix.rows.length === 0) {
      lines.push('(No event-capable platform was found on any visited page.)');
    }
    if (matrix.sandboxPageCount > 0) {
      lines.push(matrix.sandboxPageCount +
        (matrix.sandboxPageCount === 1 ? ' checkout page was' : ' checkout pages were') +
        ' Shopify Web Pixels sandboxes — pixels there run in an iframe no browser audit can see, so they are excluded from the matrix, not counted as missing.');
    }
    lines.push('Events are those observed during the walk; steps not visited are not audited.');
    return lines.join('\n');
  }

  var api = {
    FUNNEL_EVENTS: FUNNEL_EVENTS,
    EVENT_CODES: EVENT_CODES,
    buildMatrix: buildMatrix,
    formatMatrixText: formatMatrixText
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.SyncOpsMatrix = api;
})(typeof window !== 'undefined' ? window : this);
