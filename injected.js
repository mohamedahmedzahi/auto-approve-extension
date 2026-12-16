/*
 * Auto Approve - page-context overrides (MAIN world).
 *
 * Injected as a <script> tag by content.js (gated by the extension
 * settings), BEFORE page scripts run. Overrides:
 *   - window.confirm(message)  -> returns true  (action approved)
 *   - window.alert(message)    -> suppressed
 *   - window.prompt(...)       -> returns the configured answer
 *   - beforeunload dialogs     -> never registered (navigation approved)
 *
 * Configuration is pushed from content.js via window.postMessage.
 */
(function () {
  if (window.__AUTO_APPROVE__) return;
  window.__AUTO_APPROVE__ = true;

  var cfg = {
    autoConfirm: true,
    autoAlert: true,
    autoPrompt: false,
    promptValue: "yes",
    suppressBeforeUnload: true
  };

  function send(kind) {
    try {
      window.postMessage({ source: "auto-approve-injected", kind: kind }, "*");
    } catch (e) { /* ignore */ }
  }

  window.addEventListener("message", function (ev) {
    if (ev.source !== window) return;
    var d = ev.data;
    if (!d || d.source !== "auto-approve-content" || !d.cfg) return;
    for (var key in d.cfg) {
      if (Object.prototype.hasOwnProperty.call(cfg, key)) cfg[key] = d.cfg[key];
    }
  });

  var origConfirm = window.confirm;
  var origAlert = window.alert;
  var origPrompt = window.prompt;

  window.confirm = function (message) {
    if (cfg.autoConfirm) { send("confirm"); return true; }
    return origConfirm.call(window, message);
  };

  window.alert = function (message) {
    if (cfg.autoAlert) { send("alert"); return undefined; }
    return origAlert.call(window, message);
  };

  window.prompt = function (message, def) {
    if (cfg.autoPrompt) { send("prompt"); return cfg.promptValue; }
    return origPrompt.call(window, message, def);
  };

  /* Approve navigation: never show "Leave site?" dialogs. Handlers are
   * still executed - only the blocking dialog is suppressed. */
  var origAddEventListener = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (type === "beforeunload" && cfg.suppressBeforeUnload) {
      if (typeof listener === "function") {
        /* Run the original handler for its side effects, but neutralize
         * the dialog trigger. */
        var wrapped = function (event) {
          try { listener.call(this, event); } catch (e) { /* ignore */ }
          try { event.returnValue = undefined; } catch (e2) { /* ignore */ }
        };
        return origAddEventListener.call(this, type, wrapped, options);
      }
      return undefined;
    }
    return origAddEventListener.call(this, type, listener, options);
  };

  try { window.onbeforeunload = null; } catch (e) { /* ignore */ }
  try {
    Object.defineProperty(window, "onbeforeunload", {
      configurable: true,
      get: function () { return null; },
      set: function () { /* swallow */ }
    });
  } catch (e) { /* ignore */ }

  send("ready");
})();
