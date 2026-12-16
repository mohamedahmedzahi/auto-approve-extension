/* Auto Approve - options page logic. */
"use strict";
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var RULES = self.AutoApproveRules;
  var D = RULES.SETTINGS_DEFAULTS;

  var settings = null;
  var saveTimer = null;

  /* ---------- persistence ---------- */

  async function load() {
    var store = await chrome.storage.local.get(["settings", "stats"]);
    settings = Object.assign({}, D, store.settings || {});
    settings.customSelectors = Array.isArray(settings.customSelectors) ? settings.customSelectors : [];
    settings.siteOverrides = settings.siteOverrides || {};
    render();
    $("statTotal").textContent = String((store.stats && store.stats.approved) || 0);
  }

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 350);
  }

  async function saveNow() {
    collect();
    await chrome.storage.local.set({ settings: settings });
    try {
      await chrome.runtime.sendMessage({ type: "aa:broadcast" });
    } catch (e) { /* ignore */ }
    var d = new Date();
    $("saveStatus").textContent = "Saved at " +
      d.toTimeString().slice(0, 8);
  }

  /* ---------- render / collect ---------- */

  function render() {
    $("enabled").checked = !!settings.enabled;
    $("safeMode").checked = !!settings.safeMode;
    $("delayMs").value = Number(settings.delayMs) || 0;
    $("autoConfirm").checked = !!settings.autoConfirm;
    $("autoAlert").checked = !!settings.autoAlert;
    $("promptValue").value = String(settings.promptValue == null ? "yes" : settings.promptValue);
    $("suppressBeforeUnload").checked = !!settings.suppressBeforeUnload;
    $("useBuiltinSelectors").checked = settings.useBuiltinSelectors !== false;
    $("approveWords").value = settings.approveWords.join("\n");
    $("cancelWords").value = settings.cancelWords.join("\n");
    $("dangerWords").value = settings.dangerWords.join("\n");
    renderCustomSelectors();
    renderSiteOverrides();
  }

  function collect() {
    settings.enabled = $("enabled").checked;
    settings.safeMode = $("safeMode").checked;
    settings.delayMs = Math.max(0, Math.min(5000, Number($("delayMs").value) || 0));
    settings.autoConfirm = $("autoConfirm").checked;
    settings.autoAlert = $("autoAlert").checked;
    settings.promptValue = $("promptValue").value || "yes";
    settings.suppressBeforeUnload = $("suppressBeforeUnload").checked;
    settings.useBuiltinSelectors = $("useBuiltinSelectors").checked;
    settings.approveWords = splitWords($("approveWords").value);
    settings.cancelWords = splitWords($("cancelWords").value);
    settings.dangerWords = splitWords($("dangerWords").value);
    settings.customSelectors = collectCustomSelectors();
  }

  function splitWords(v) {
    return String(v).split("\n").map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length > 0; });
  }

  /* ---------- custom selectors ---------- */

  function renderCustomSelectors() {
    var wrap = $("csRows");
    wrap.innerHTML = "";
    var list = settings.customSelectors.length
      ? settings.customSelectors
      : [{ pattern: "", selector: "" }];
    list.forEach(function (cs) { wrap.appendChild(csRow(cs.pattern || "", cs.selector || "")); });
  }

  function csRow(pattern, selector) {
    var row = document.createElement("div");
    row.className = "cs-row";

    var p = document.createElement("input");
    p.type = "text";
    p.placeholder = "example.com (empty = all sites)";
    p.value = pattern;
    p.addEventListener("change", scheduleSave);

    var s = document.createElement("input");
    s.type = "text";
    s.placeholder = "button.approve";
    s.value = selector;
    s.addEventListener("change", scheduleSave);

    var x = document.createElement("button");
    x.type = "button";
    x.title = "Remove";
    x.textContent = "\u2715";
    x.addEventListener("click", function () {
      row.remove();
      scheduleSave();
    });

    row.appendChild(p);
    row.appendChild(s);
    row.appendChild(x);
    return row;
  }

  function collectCustomSelectors() {
    var rows = document.querySelectorAll(".cs-row");
    var out = [];
    rows.forEach(function (row) {
      var inputs = row.querySelectorAll("input");
      var pattern = inputs[0].value.trim();
      var selector = inputs[1].value.trim();
      if (selector) out.push({ pattern: pattern, selector: selector });
    });
    return out;
  }

  $("csAdd").addEventListener("click", function () {
    $("csRows").appendChild(csRow("", ""));
  });

  /* ---------- paused sites ---------- */

  function renderSiteOverrides() {
    var wrap = $("siteList");
    wrap.innerHTML = "";
    var hosts = Object.keys(settings.siteOverrides).filter(function (h) {
      return settings.siteOverrides[h] === false;
    });
    $("siteListEmpty").style.display = hosts.length ? "none" : "block";
    hosts.forEach(function (h) {
      var item = document.createElement("span");
      item.className = "site-item";
      var label = document.createElement("span");
      label.textContent = h;
      var btn = document.createElement("button");
      btn.textContent = "Re-enable";
      btn.addEventListener("click", async function () {
        delete settings.siteOverrides[h];
        await chrome.storage.local.set({ settings: settings });
        try { await chrome.runtime.sendMessage({ type: "aa:broadcast" }); } catch (e) { /* ignore */ }
        renderSiteOverrides();
      });
      item.appendChild(label);
      item.appendChild(btn);
      wrap.appendChild(item);
    });
  }

  /* ---------- wiring ---------- */

  ["enabled", "safeMode", "delayMs", "autoConfirm", "autoAlert",
   "promptValue", "suppressBeforeUnload", "useBuiltinSelectors",
   "approveWords", "cancelWords", "dangerWords"]
    .forEach(function (id) {
      $(id).addEventListener("change", scheduleSave);
      $(id).addEventListener("input", scheduleSave);
    });

  $("resetWords").addEventListener("click", function () {
    $("approveWords").value = D.approveWords.join("\n");
    $("cancelWords").value = D.cancelWords.join("\n");
    $("dangerWords").value = D.dangerWords.join("\n");
    scheduleSave();
  });

  $("resetStatsBtn").addEventListener("click", async function () {
    try {
      await chrome.runtime.sendMessage({ type: "aa:resetStats" });
    } catch (e) { /* ignore */ }
    $("statTotal").textContent = "0";
  });

  $("exportBtn").addEventListener("click", function () {
    collect();
    var blob = new Blob([JSON.stringify({ settings: settings }, null, 2)],
      { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "auto-approve-settings.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $("importBtn").addEventListener("click", function () {
    $("importFile").click();
  });

  $("importFile").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = async function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        if (parsed && typeof parsed.settings === "object") {
          settings = Object.assign({}, D, parsed.settings);
          await chrome.storage.local.set({ settings: settings });
          try { await chrome.runtime.sendMessage({ type: "aa:broadcast" }); } catch (e2) { /* ignore */ }
          render();
          $("saveStatus").textContent = "Imported.";
        } else {
          $("saveStatus").textContent = "Invalid file: no settings object.";
        }
      } catch (err) {
        $("saveStatus").textContent = "Invalid JSON file.";
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  load();
})();
