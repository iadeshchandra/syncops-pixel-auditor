/*
 * SyncOps Pixel Auditor — background service worker (v3).
 *
 * Two jobs, both user-initiated:
 *   1. A right-click menu entry, "Audit this page with SyncOps Pixel
 *      Auditor", which opens the side panel on the clicked tab.
 *   2. Panel behaviour: clicking the toolbar icon keeps opening the
 *      POPUP (the quick-launch) — the side panel is opened explicitly
 *      from the popup button or the context menu, never hijacked.
 *
 * No network calls, no listeners on page content, nothing collected.
 * Every chrome.* call is guarded: if an API is unavailable the worker
 * quietly does nothing rather than throwing.
 */
'use strict';

try {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false })
      .catch(function () { /* older Chrome — popup stays default anyway */ });
  }
} catch (e) { /* sidePanel API unavailable */ }

try {
  chrome.runtime.onInstalled.addListener(function () {
    try {
      chrome.contextMenus.removeAll(function () {
        void chrome.runtime.lastError;
        try {
          chrome.contextMenus.create({
            id: 'pa-audit-page',
            title: 'Audit this page with SyncOps Pixel Auditor',
            contexts: ['page']
          }, function () { void chrome.runtime.lastError; });
        } catch (e) { /* contextMenus unavailable */ }
      });
    } catch (e) { /* contextMenus unavailable */ }

    try {
      if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
        chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false })
          .catch(function () { /* ignore */ });
      }
    } catch (e) { /* sidePanel API unavailable */ }
  });
} catch (e) { /* runtime API unavailable */ }

try {
  chrome.contextMenus.onClicked.addListener(function (info, tab) {
    if (!info || info.menuItemId !== 'pa-audit-page') return;
    if (!tab || typeof tab.id !== 'number') return;
    try {
      if (chrome.sidePanel && chrome.sidePanel.open) {
        var p = chrome.sidePanel.open({ tabId: tab.id });
        if (p && typeof p.catch === 'function') p.catch(function () { /* ignore */ });
      }
    } catch (e) { /* sidePanel API unavailable */ }
  });
} catch (e) { /* contextMenus API unavailable */ }
