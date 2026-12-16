/*
 * Auto Approve - background service worker.
 * Keeps settings defaults, statistics, the toolbar badge and relays
 * settings-change broadcasts to every open tab.
 */
"use strict";
importScripts("lib/rules.js");

var RULES = self.AutoApproveRules;

function safeHost(u) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch (e) {
    return "";
  }
}

function getStore() {
  return chrome.storage.local.get(["settings", "stats", "history"]);
}

function updateBadge(count) {
  var text = count > 0 ? (count > 999 ? "999+" : String(count)) : "";
  try {
    chrome.action.setBadgeText({ text: text });
    chrome.action.setBadgeBackgroundColor({ color: "#22c55e" });
  } catch (e) {
    /* action API unavailable - ignore */
  }
}

async function seedDefaults() {
  var store = await chrome.storage.local.get(["settings", "stats"]);
  var patch = {};
  if (!store.settings) patch.settings = RULES.SETTINGS_DEFAULTS;
  if (!store.stats) patch.stats = { approved: 0 };
  if (Object.keys(patch).length) await chrome.storage.local.set(patch);
  updateBadge((store.stats && store.stats.approved) || 0);
}

chrome.runtime.onInstalled.addListener(seedDefaults);

chrome.runtime.onStartup.addListener(async function () {
  var store = await getStore();
  updateBadge((store.stats && store.stats.approved) || 0);
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  (async function () {
    switch (msg && msg.type) {
      case "aa:approved": {
        var store = await getStore();
        var stats = store.stats || { approved: 0 };
        stats.approved += 1;
        var history = Array.isArray(store.history) ? store.history : [];
        history.unshift({
          t: Date.now(),
          kind: msg.kind || "button",
          text: String(msg.text || "").slice(0, 80),
          host: sender && sender.tab && sender.tab.url ? safeHost(sender.tab.url) : ""
        });
        if (history.length > 200) history.length = 200;
        await chrome.storage.local.set({ stats: stats, history: history });
        updateBadge(stats.approved);
        sendResponse({ ok: true, approved: stats.approved });
        break;
      }
      case "aa:broadcast": {
        var tabs = await chrome.tabs.query({});
        for (var i = 0; i < tabs.length; i++) {
          if (tabs[i].id != null) {
            try {
              await chrome.tabs.sendMessage(tabs[i].id, { type: "aa:settingsChanged" });
            } catch (e) {
              /* tab without our content script - ignore */
            }
          }
        }
        sendResponse({ ok: true });
        break;
      }
      case "aa:resetStats": {
        await chrome.storage.local.set({ stats: { approved: 0 }, history: [] });
        updateBadge(0);
        sendResponse({ ok: true });
        break;
      }
      default:
        sendResponse({ ok: false });
    }
  })();
  return true; /* async sendResponse */
});
