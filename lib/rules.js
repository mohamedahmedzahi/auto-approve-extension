/*
 * Auto Approve - shared rules, word lists and matching engine.
 *
 * This file is loaded everywhere:
 *  - as a content script (before content.js) on every http/https page,
 *  - by the service worker via importScripts("lib/rules.js"),
 *  - by the popup and options pages via <script src="lib/rules.js">,
 *  - by Node unit tests via require() (tests/rules.test.js).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) { module.exports = api; }
  root.AutoApproveRules = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* Text that means "yes, go ahead" (button labels we may click). */
  var APPROVE_WORDS = [
    // English
    "ok", "okay", "yes", "yep", "yeah", "sure", "allow", "allow all",
    "accept", "accept all", "accept all cookies", "agree", "i agree",
    "agree all", "agree and continue", "approve", "approve all", "confirm",
    "continue", "proceed", "proceed anyway", "got it", "i understand",
    "understood", "dismiss", "skip", "skip all", "trust",
    "yes i trust the authors", "enable", "enable all", "grant", "grant all",
    "allow and continue", "continue anyway",
    // Chinese (simplified / traditional)
    "同意", "确定", "确认", "允许", "接受", "同意并继续", "全部同意", "允许所有",
    "知道了", "好的", "继续",
    // French
    "accepter", "j'accepte", "accepter tout", "tout accepter", "autoriser",
    "autoriser tout", "oui", "d'accord", "continuer", "valider",
    "j'ai compris", "je comprends",
    // Spanish
    "aceptar", "aceptar todo", "permitir", "permitir todo", "sí", "si",
    "continuar", "de acuerdo", "vale", "lo entiendo", "acepto",
    // German
    "akzeptieren", "alle akzeptieren", "alles akzeptieren", "zustimmen",
    "einverstanden", "erlauben", "fortfahren", "weiter", "ja", "verstanden",
    // Portuguese
    "aceitar", "aceitar tudo", "sim", "permitir", "permitir todo",
    "permitir tudo", "continuar", "concordo", "aceito", "entendi",
    // Japanese
    "同意する", "同意", "許可", "はい", "続行", "続ける", "すべて許可",
    "同意して続行", "理解しました", "許諾", "承諾",
    // Korean
    "동의", "허용", "모두 동의", "모두 허용", "수락", "확인", "계속",
    "계속하기", "예", "알겠습니다",
    // Russian
    "принять", "принять все", "согласиться", "согласен", "разрешить",
    "разрешить все", "продолжить", "да", "хорошо", "я понял", "ок",
    // Arabic
    "موافق", "نعم", "سماح", "قبول", "متابعة", "حاضر", "فهمت", "أوافق",
    "السماح"
  ];

  /* Text that means "no" - always checked first and never clicked. */
  var CANCEL_WORDS = [
    // English
    "cancel", "deny", "denied", "block", "reject", "refuse", "decline",
    "disallow", "don't allow", "do not allow", "never", "no thanks",
    "not now", "later", "maybe later", "stop", "abort", "reject all",
    "block all", "deny all", "decline all", "no",
    // Chinese
    "取消", "拒绝", "不允许", "不要", "不能", "不确定", "不", "禁止",
    // French
    "annuler", "refuser", "bloquer", "non merci", "plus tard", "non",
    // Spanish
    "cancelar", "rechazar", "bloquear", "no gracias", "ahora no",
    // German
    "abbrechen", "ablehnen", "blockieren", "nein", "nein danke", "später",
    "jetzt nicht",
    // Portuguese
    "cancelar", "recusar", "bloquear", "não", "agora não", "não obrigado",
    // Japanese
    "キャンセル", "拒否", "許可しない", "後で",
    // Korean
    "취소", "거부", "거절", "나중에", "허용 안 함",
    // Russian
    "отмена", "отменить", "нет", "блокировать", "отклонить", "отказаться",
    // Arabic
    "إلغاء", "رفض", "لا", "منع", "لاحقًا"
  ];

  /* Money / destructive text - skipped while safe mode is on. */
  var DANGER_WORDS = [
    // English
    "pay", "payment", "pay now", "purchase", "buy", "buy now", "checkout",
    "order", "place order", "subscribe", "unsubscribe", "subscription",
    "charge", "charged", "delete", "remove",
    "erase", "format", "destroy", "irreversible", "refund", "invoice",
    "billing", "transfer", "withdraw", "send money", "donate", "renew",
    // Chinese
    "支付", "付款", "购买", "订阅", "退订", "删除", "移除", "转账", "退款",
    // French
    "payer", "paiement", "achat", "acheter", "supprimer", "abonnement",
    // Spanish
    "pagar", "pago", "compra", "comprar", "eliminar", "borrar", "suscripción",
    // German
    "kaufen", "bezahlen", "bezahlung", "löschen", "entfernen", "kündigen",
    // Japanese
    "支払い", "購入", "削除", "解約",
    // Korean
    "결제", "구매", "삭제", "구독",
    // Russian
    "оплатить", "оплата", "купить", "покупка", "удалить", "удаление",
    "подписка",
    // Arabic
    "دفع", "شراء", "حذف", "الاشتراك"
  ];

  /* Well-known consent / cookie banner accept buttons (CSS selectors). */
  var BUILTIN_SELECTORS = [
    "#onetrust-accept-btn-handler",                                  // OneTrust
    ".cky-btn-accept",                                               // CookieYes
    "#CybotCookieBotDialogBodyLevelButtonLevelOptinAllowAll",         // Cookiebot
    ".fc-cta-consent",                                               // Google Funding Choices
    "#cookiescript_accept",                                          // CookieScript
    ".js-cookie-consent-accept",                                     // generic
    "#gdpr-cookie-agree",                                            // TermsFeed
    ".cc-allow",                                                     // cookieconsent
    ".cc-btn-allow",
    "#cookie_action_close_header",                                   // Cookie Law Info
    ".cmpboxbtnaccept",                                              // consentmanager
    ".cm-btn-accept",
    "[data-testid=\"uc-accept-all-button\"]",                        // Usercentrics
    "#truste-consent-button",                                        // TrustArc
    ".qc-cmp2-summary-buttons button[mode=\"primary\"]",              // Quantcast
    "button[data-testid=\"cookie-policy-dialog-accept-button\"]"     // LinkedIn
  ];

  /* Elements we consider as possible approval buttons when scanning the DOM. */
  var CANDIDATE_SELECTOR =
    "button, input[type=\"button\"], input[type=\"submit\"], " +
    "[role=\"button\"], .btn, .button, [class*=\"btn\" i]";

  /* Default settings (also the schema for the options page). */
  var SETTINGS_DEFAULTS = {
    version: 1,
    enabled: true,            // master switch
    safeMode: true,           // skip money / destructive contexts
    delayMs: 250,             // delay before clicking an approval button
    autoConfirm: true,        // window.confirm() -> true
    autoAlert: true,          // window.alert() -> suppressed
    autoPrompt: false,        // window.prompt() -> configured answer
    promptValue: "yes",
    suppressBeforeUnload: true, // no "leave site?" dialogs
    useBuiltinSelectors: true,   // click known consent banner buttons
    approveWords: APPROVE_WORDS.slice(),
    cancelWords: CANCEL_WORDS.slice(),
    dangerWords: DANGER_WORDS.slice(),
    customSelectors: [],       // [{ pattern: "example.com", selector: "button.ok" }]
    siteOverrides: {}          // { "example.com": false } - per-site pause
  };

  function normalizeText(s) {
    return String(s == null ? "" : s)
      .toLowerCase()
      .replace(/[\s\u00a0]+/g, " ")
      .trim();
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  var ASCII_ONLY = /^[\x20-\x7e]*$/;

  /* Does the normalized `text` match the phrase `word`?
   * ASCII phrases are matched on word boundaries ("ok" must not match
   * "book"); non-ASCII phrases (CJK, Arabic, ...) use substring matching. */
  function phraseMatches(word, text) {
    var w = normalizeText(word);
    var t = normalizeText(text);
    if (!w || !t) return false;
    if (t === w) return true;
    if (ASCII_ONLY.test(w)) {
      var re = new RegExp("(^|[^a-z0-9])" + escapeRegExp(w) + "([^a-z0-9]|$)");
      return re.test(t);
    }
    return t.indexOf(w) !== -1;
  }

  function matchesAny(words, text) {
    if (!words || !words.length) return false;
    var t = normalizeText(text);
    if (!t) return false;
    for (var i = 0; i < words.length; i++) {
      if (phraseMatches(words[i], t)) return true;
    }
    return false;
  }

  function isCancelText(text, cancelWords) {
    return matchesAny(cancelWords || CANCEL_WORDS, text);
  }

  function isDangerText(text, dangerWords) {
    return matchesAny(dangerWords || DANGER_WORDS, text);
  }

  /* Main decision for a button label. `opts` is the settings object. */
  function shouldApproveText(text, opts) {
    var o = opts || {};
    var t = normalizeText(text);
    if (!t || t.length > 60) return false;
    if (isCancelText(t, o.cancelWords)) return false;
    if (!matchesAny(o.approveWords || APPROVE_WORDS, t)) return false;
    if (o.safeMode !== false && isDangerText(t, o.dangerWords)) return false;
    return true;
  }

  /* URL pattern matching for custom selectors.
   *  - empty pattern  -> matches every site
   *  - "example.com"  -> hostname match (subdomains included, www ignored)
   *  - "*://*.example.com/*" -> glob match against the full URL
   *  - "*" -> matches every site */
  function urlMatchesPattern(url, pattern) {
    var p = String(pattern == null ? "" : pattern).trim();
    if (!p || p === "*") return true;
    if (p.indexOf("://") === -1) {
      try {
        var h = new URL(url).hostname.replace(/^www\./, "");
        var ph = p.replace(/^www\./, "").replace(/^\*\./, "").replace(/\*$/, "");
        return h === ph || h.slice(-(ph.length + 1)) === "." + ph;
      } catch (e) {
        return false;
      }
    }
    var re = "^";
    for (var i = 0; i < p.length; i++) {
      re += p.charAt(i) === "*" ? ".*" : escapeRegExp(p.charAt(i));
    }
    try {
      return new RegExp(re + "$", "i").test(url);
    } catch (e) {
      return false;
    }
  }

  return {
    APPROVE_WORDS: APPROVE_WORDS,
    CANCEL_WORDS: CANCEL_WORDS,
    DANGER_WORDS: DANGER_WORDS,
    BUILTIN_SELECTORS: BUILTIN_SELECTORS,
    CANDIDATE_SELECTOR: CANDIDATE_SELECTOR,
    SETTINGS_DEFAULTS: SETTINGS_DEFAULTS,
    normalizeText: normalizeText,
    escapeRegExp: escapeRegExp,
    phraseMatches: phraseMatches,
    matchesAny: matchesAny,
    isCancelText: isCancelText,
    isDangerText: isDangerText,
    shouldApproveText: shouldApproveText,
    urlMatchesPattern: urlMatchesPattern
  };
});
