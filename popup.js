/* Auto Approve - popup logic. */
"use strict";
(async function () {
  var $ = function (id) { return document.getElementById(id); };
  var REPO_URL = "https://github.com/mohamedahmedzahi/auto-approve-extension";

  var store = await chrome.storage.local.get(["settings", "stats", "history"]);
  var settings = Object.assign({}, self.AutoApproveRules.SETTINGS_DEFAULTS, store.settings || {});
  var stats = store.stats || { approved: 0 };
  var history = Array.isArray(store.history) ? store.history : [];

  /* Current tab / site */
  var host = "";
  var siteSupported = false;
  try {
    var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    var tab = tabs && tabs[0];
    if (tab && tab.url) {
      var u = new URL(tab.url);
      if (u.protocol === "http:" || u.protocol === "https:") {
        host = u.hostname.replace(/^www\./, "");
        siteSupported = true;
      }
    }
  } catch (e) { /* not a normal web page */ }

  /* Initial UI state */
  $("masterToggle").checked = !!settings.enabled;
  $("safeToggle").checked = !!settings.safeMode;
  $("leaveToggle").checked = !!settings.suppressBeforeUnload;
  $("siteLabel").textContent = siteSupported ? host : "not a web page";
  if (siteSupported) {
    $("siteToggle").checked = settings.siteOverrides[host] !== false;
  } else {
    $("siteToggle").disabled = true;
  }
  $("statTotal").textContent = String(stats.approved || 0);
  $("repoLink").href = REPO_URL;

  /* Recent activity */
  var ul = $("recentList");
  ul.innerHTML = "";
  if (!history.length) {
    var li0 = document.createElement("li");
    li0.className = "empty";
    li0.textContent = "Nothing approved yet";
    ul.appendChild(li0);
  } else {
    history.slice(0, 8).forEach(function (h) {
      var li = document.createElement("li");
      var k = document.createElement("span");
      k.className = "kind kind-" + String(h.kind || "button");
      k.textContent = h.kind || "button";
      var s = document.createElement("span");
      s.textContent = (h.host || "") + (h.text ? ": " + h.text : "");
      li.appendChild(k);
      li.appendChild(s);
      ul.appendChild(li);
    });
  }

  function refreshState() {
    var on = !!settings.enabled &&
             siteSupported &&
             settings.siteOverrides[host] !== false;
    $("statusDot").classList.toggle("on", on);
    $("stateText").textContent = !settings.enabled
      ? "Paused everywhere"
      : !siteSupported
        ? "Not active on this page"
        : settings.siteOverrides[host] === false
          ? "Paused on " + host
          : "Active on " + host;
  }

  async function save() {
    await chrome.storage.local.set({ settings: settings });
    try {
      await chrome.runtime.sendMessage({ type: "aa:broadcast" });
    } catch (e) { /* ignore */ }
    refreshState();
  }

  $("masterToggle").addEventListener("change", function (e) {
    settings.enabled = e.target.checked;
    save();
  });

  $("safeToggle").addEventListener("change", function (e) {
    settings.safeMode = e.target.checked;
    save();
  });

  $("leaveToggle").addEventListener("change", function (e) {
    settings.suppressBeforeUnload = e.target.checked;
    save();
  });

  $("siteToggle").addEventListener("change", function (e) {
    if (!host) return;
    if (e.target.checked) delete settings.siteOverrides[host];
    else settings.siteOverrides[host] = false;
    save();
  });

  $("openOptions").addEventListener("click", function () {
    chrome.runtime.openOptionsPage();
  });

  refreshState();
})();
