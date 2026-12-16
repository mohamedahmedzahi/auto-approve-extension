/*
 * Auto Approve - content script (isolated world).
 *
 * Three layers of auto-approval:
 *   1. Page-context overrides for native dialogs (injected.js):
 *      window.confirm() -> true, window.alert() -> suppressed,
 *      window.prompt() -> configured answer, beforeunload dialogs removed.
 *   2. Built-in CSS selectors for well-known cookie/consent banners.
 *   3. Keyword engine: clicks visible buttons whose label is an
 *      approval phrase ("OK", "Allow", "Accept all", "同意", ...),
 *      skipping cancel phrases and, in safe mode, money/destructive text.
 * Custom selectors configured by the user are also clicked.
 */
"use strict";
(function () {
  if (window.__AA_CONTENT__) return;
  window.__AA_CONTENT__ = true;

  var RULES = self.AutoApproveRules;
  var MAX_CLICKS = 100; /* runaway protection per page */

  var settings = null;
  var started = false;
  var observer = null;
  var intervalTimer = null;
  var scanPending = false;
  var clickCount = 0;
  var clicked = new WeakSet();

  /* ---------- settings ---------- */

  function siteKey(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch (e) {
      return "";
    }
  }

  async function loadSettings() {
    try {
      var got = await chrome.storage.local.get("settings");
      return Object.assign({}, RULES.SETTINGS_DEFAULTS, got.settings || {});
    } catch (e) {
      return Object.assign({}, RULES.SETTINGS_DEFAULTS);
    }
  }

  function isEffectiveOn() {
    if (!settings || !settings.enabled) return false;
    if (location.protocol !== "http:" && location.protocol !== "https:") return false;
    return settings.siteOverrides[siteKey(location.href)] !== false;
  }

  async function init() {
    settings = await loadSettings();
    apply();
  }

  function apply() {
    if (isEffectiveOn()) start();
    else stop();
  }

  /* ---------- start / stop ---------- */

  function start() {
    if (started) {
      pushInjectedConfig();
      return;
    }
    started = true;
    injectMainWorld();
    pushInjectedConfig();
    ensureRoot(function () {
      observer = new MutationObserver(scheduleScan);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style", "hidden", "disabled", "aria-hidden", "open"]
      });
      intervalTimer = setInterval(function () { scan(); }, 1200);
      window.addEventListener("load", function () { scan(); });
      scan();
    });
  }

  function stop() {
    if (!started) return;
    started = false;
    if (observer) { observer.disconnect(); observer = null; }
    if (intervalTimer) { clearInterval(intervalTimer); intervalTimer = null; }
    /* Tell the page-context overrides to stand down. */
    try {
      window.postMessage({
        source: "auto-approve-content",
        cfg: {
          autoConfirm: false,
          autoAlert: false,
          autoPrompt: false,
          suppressBeforeUnload: false
        }
      }, "*");
    } catch (e) { /* ignore */ }
  }

  function ensureRoot(fn) {
    if (document.documentElement) { fn(); return; }
    var mo = new MutationObserver(function () {
      if (document.documentElement) {
        mo.disconnect();
        fn();
      }
    });
    mo.observe(document, { childList: true });
  }

  /* ---------- page-context overrides ---------- */

  function injectMainWorld() {
    if (window.__AA_INJECTED_REQUESTED__) return;
    window.__AA_INJECTED_REQUESTED__ = true;
    try {
      var s = document.createElement("script");
      s.src = chrome.runtime.getURL("injected.js");
      s.async = false;
      (document.head || document.documentElement).appendChild(s);
      s.addEventListener("load", function () { s.remove(); });
      s.addEventListener("error", function () { s.remove(); });
    } catch (e) { /* ignore */ }
  }

  function pushInjectedConfig() {
    try {
      window.postMessage({
        source: "auto-approve-content",
        cfg: {
          autoConfirm: !!settings.autoConfirm,
          autoAlert: !!settings.autoAlert,
          autoPrompt: !!settings.autoPrompt,
          promptValue: String(settings.promptValue == null ? "yes" : settings.promptValue),
          suppressBeforeUnload: !!settings.suppressBeforeUnload
        }
      }, "*");
    } catch (e) { /* ignore */ }
  }

  /* Reports from the page-context overrides (confirm/alert/prompt). */
  window.addEventListener("message", function (ev) {
    if (ev.source !== window) return;
    var d = ev.data;
    if (!d || d.source !== "auto-approve-injected") return;
    report(d.kind, "(native " + d.kind + ")");
  });

  function report(kind, text) {
    try {
      var p = chrome.runtime.sendMessage({
        type: "aa:approved",
        kind: kind,
        text: text,
        url: location.href
      });
      if (p && typeof p.catch === "function") p.catch(function () {});
    } catch (e) { /* ignore */ }
  }

  /* ---------- DOM scanning ---------- */

  function scheduleScan() {
    if (scanPending) return;
    scanPending = true;
    setTimeout(function () {
      scanPending = false;
      scan();
    }, 150);
  }

  function scan() {
    if (!started || !isEffectiveOn() || clickCount >= MAX_CLICKS) return;
    var els = new Set(document.querySelectorAll(RULES.CANDIDATE_SELECTOR));

    /* Add elements targeted by custom selectors (any element type). */
    var customs = settings.customSelectors || [];
    for (var i = 0; i < customs.length; i++) {
      var cs = customs[i];
      if (!cs || !cs.selector) continue;
      if (!RULES.urlMatchesPattern(location.href, cs.pattern)) continue;
      try {
        var found = document.querySelectorAll(cs.selector);
        found.forEach(function (el) { els.add(el); });
      } catch (e) { /* invalid selector - ignore */ }
    }

    var delay = Math.max(0, Math.min(5000, Number(settings.delayMs) || 0));
    var list = Array.from(els);
    for (var j = 0; j < list.length; j++) {
      if (clickCount >= MAX_CLICKS) break;
      var el = list[j];
      if (clicked.has(el) || el.getAttribute("data-aa") === "1") continue;
      if (!isVisible(el)) continue;
      var decision = evaluate(el);
      if (!decision) continue;
      clicked.add(el);
      try { el.setAttribute("data-aa", "1"); } catch (e) { /* ignore */ }
      clickCount += 1;
      (function (target, d, wait) {
        if (wait === 0) doClick(target, d);
        else setTimeout(function () { doClick(target, d); }, wait);
      })(el, decision, delay);
    }
  }

  function doClick(el, decision) {
    try {
      if (el.isConnected) {
        el.click();
        report(decision.kind, decision.text);
      }
    } catch (e) { /* ignore */ }
  }

  function evaluate(el) {
    var text = textOf(el);

    /* 1. Custom selectors (explicit user intent - bypass keywords). */
    var customs = settings.customSelectors || [];
    for (var i = 0; i < customs.length; i++) {
      var cs = customs[i];
      if (!cs || !cs.selector) continue;
      if (!RULES.urlMatchesPattern(location.href, cs.pattern)) continue;
      try {
        if (el.matches(cs.selector)) return { kind: "selector", text: text || cs.selector };
      } catch (e) { /* ignore */ }
    }

    /* 2. Built-in consent banner selectors. */
    if (settings.useBuiltinSelectors !== false) {
      var b = RULES.BUILTIN_SELECTORS;
      for (var k = 0; k < b.length; k++) {
        try {
          if (el.matches(b[k])) return { kind: "consent", text: text || b[k] };
        } catch (e) { /* ignore */ }
      }
    }

    /* 3. Keyword engine with safe-mode context check. */
    if (!text) return null;
    if (!RULES.shouldApproveText(text, settings)) return null;
    if (settings.safeMode !== false && isDangerousContext(el, text)) return null;
    return { kind: "button", text: text };
  }

  /* In safe mode, also inspect the surrounding dialog/modal/form text. */
  function isDangerousContext(el, text) {
    var ctx = null;
    try {
      ctx = el.closest(
        "dialog, [role=\"dialog\"], [aria-modal=\"true\"], " +
        "[class*=\"modal\" i], [class*=\"dialog\" i], form"
      );
    } catch (e) { /* ignore */ }
    var ctxText = "";
    if (ctx) {
      try { ctxText = (ctx.innerText || ctx.textContent || "").slice(0, 400); } catch (e) { /* ignore */ }
    }
    return RULES.isDangerText(text + " " + ctxText, settings.dangerWords);
  }

  function textOf(el) {
    var t = "";
    try {
      if (el.tagName === "INPUT") {
        t = el.value || el.getAttribute("aria-label") || el.title || "";
      } else {
        t = el.innerText || el.textContent ||
            el.getAttribute("aria-label") || el.title || "";
      }
    } catch (e) { return ""; }
    t = String(t).replace(/\s+/g, " ").trim();
    return t.length > 80 ? "" : t; /* long text is not an approval button */
  }

  function isVisible(el) {
    try {
      if (!el.isConnected) return false;
      if (el.disabled || el.getAttribute("aria-disabled") === "true") return false;
      var rects = el.getClientRects();
      if (!rects || rects.length === 0) return false;
      var r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      var st = window.getComputedStyle(el);
      if (st.visibility === "hidden" || st.display === "none" || st.opacity === "0") return false;
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- live settings reload ---------- */

  try {
    chrome.runtime.onMessage.addListener(function (msg) {
      if (msg && msg.type === "aa:settingsChanged") init();
    });
  } catch (e) { /* ignore */ }

  init();
})();
