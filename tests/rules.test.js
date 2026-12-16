/* Auto Approve - unit tests for the matching engine.
 * Run:  node tests/rules.test.js
 */
"use strict";

var assert = require("assert");
var R = require("../lib/rules.js");

var checked = 0;
function ok(label, fn) {
  fn();
  checked++;
  console.log("  ok - " + label);
}

console.log("rules.js unit tests");

ok("normalizeText collapses whitespace and lowercases", function () {
  assert.strictEqual(R.normalizeText("  OK   Got\tIt "), "ok got it");
});

ok("ASCII phrases match on word boundaries only", function () {
  assert.strictEqual(R.phraseMatches("ok", "ok"), true);
  assert.strictEqual(R.phraseMatches("ok", "Ok, got it"), true);
  assert.strictEqual(R.phraseMatches("ok", "book"), false);
  assert.strictEqual(R.phraseMatches("ok", "lookup"), false);
  assert.strictEqual(R.phraseMatches("allow", "Allow all"), true);
});

ok("basic English approvals", function () {
  assert.strictEqual(R.shouldApproveText("OK", {}), true);
  assert.strictEqual(R.shouldApproveText("Ok, got it", {}), true);
  assert.strictEqual(R.shouldApproveText("Allow", {}), true);
  assert.strictEqual(R.shouldApproveText("Allow all", {}), true);
  assert.strictEqual(R.shouldApproveText("Accept all cookies", {}), true);
  assert.strictEqual(R.shouldApproveText("Yes, I trust the authors", {}), true);
  assert.strictEqual(R.shouldApproveText("Proceed anyway", {}), true);
});

ok("cancel phrases are never approved", function () {
  assert.strictEqual(R.shouldApproveText("Cancel", {}), false);
  assert.strictEqual(R.shouldApproveText("Block", {}), false);
  assert.strictEqual(R.shouldApproveText("Don't allow", {}), false);
  assert.strictEqual(R.shouldApproveText("Do not allow", {}), false);
  assert.strictEqual(R.shouldApproveText("Disallow", {}), false);
  assert.strictEqual(R.shouldApproveText("Not now", {}), false);
  assert.strictEqual(R.shouldApproveText("No thanks", {}), false);
  assert.strictEqual(R.shouldApproveText("Reject all", {}), false);
});

ok("safe mode blocks money / destructive text", function () {
  assert.strictEqual(R.shouldApproveText("Confirm payment", { safeMode: true }), false);
  assert.strictEqual(R.shouldApproveText("Confirm payment", { safeMode: false }), true);
  assert.strictEqual(R.shouldApproveText("Yes, place order", { safeMode: true }), false);
  assert.strictEqual(R.shouldApproveText("OK, delete everything", { safeMode: true }), false);
});

ok("multilingual approvals", function () {
  assert.strictEqual(R.shouldApproveText("同意", {}), true);
  assert.strictEqual(R.shouldApproveText("全部同意", {}), true);
  assert.strictEqual(R.shouldApproveText("确定", {}), true);
  assert.strictEqual(R.shouldApproveText("J'accepte", {}), true);
  assert.strictEqual(R.shouldApproveText("Tout accepter", {}), true);
  assert.strictEqual(R.shouldApproveText("Aceptar todo", {}), true);
  assert.strictEqual(R.shouldApproveText("Alle akzeptieren", {}), true);
  assert.strictEqual(R.shouldApproveText("Aceitar tudo", {}), true);
  assert.strictEqual(R.shouldApproveText("同意して続行", {}), true);
  assert.strictEqual(R.shouldApproveText("모두 동의", {}), true);
  assert.strictEqual(R.shouldApproveText("Продолжить", {}), true);
  assert.strictEqual(R.shouldApproveText("موافق", {}), true);
});

ok("multilingual cancels", function () {
  assert.strictEqual(R.shouldApproveText("取消", {}), false);
  assert.strictEqual(R.shouldApproveText("拒绝", {}), false);
  assert.strictEqual(R.shouldApproveText("不同意", {}), false);
  assert.strictEqual(R.shouldApproveText("確定刪除", { safeMode: true }), false);
  assert.strictEqual(R.isCancelText("取消"), true);
});

ok("overly long labels are ignored", function () {
  assert.strictEqual(R.shouldApproveText(new Array(30).join("ok "), {}), false);
});

ok("danger detection on dialog context text", function () {
  assert.strictEqual(R.isDangerText("Subscription confirmed - you will be charged"), true);
  assert.strictEqual(R.isDangerText("Just a cookie notice"), false);
});

ok("urlMatchesPattern - empty and glob-all patterns match everything", function () {
  assert.strictEqual(R.urlMatchesPattern("https://any.example.com/x", ""), true);
  assert.strictEqual(R.urlMatchesPattern("https://any.example.com/x", "*"), true);
});

ok("urlMatchesPattern - bare hostname patterns", function () {
  assert.strictEqual(R.urlMatchesPattern("https://example.com/", "example.com"), true);
  assert.strictEqual(R.urlMatchesPattern("https://www.example.com/", "example.com"), true);
  assert.strictEqual(R.urlMatchesPattern("https://app.example.com/x", "example.com"), true);
  assert.strictEqual(R.urlMatchesPattern("https://example.org/", "example.com"), false);
  assert.strictEqual(R.urlMatchesPattern("https://notexample.com/", "example.com"), false);
});

ok("urlMatchesPattern - URL glob patterns", function () {
  assert.strictEqual(R.urlMatchesPattern("https://app.example.com/x", "*://*.example.com/*"), true);
  assert.strictEqual(R.urlMatchesPattern("https://other.com/y", "*://*.example.com/*"), false);
  assert.strictEqual(R.urlMatchesPattern("http://example.com/a/b", "*://example.com/*"), true);
});

ok("defaults include all word groups", function () {
  assert.ok(Array.isArray(R.SETTINGS_DEFAULTS.approveWords));
  assert.ok(R.SETTINGS_DEFAULTS.approveWords.indexOf("ok") !== -1);
  assert.ok(R.SETTINGS_DEFAULTS.cancelWords.indexOf("cancel") !== -1);
  assert.ok(R.SETTINGS_DEFAULTS.dangerWords.indexOf("delete") !== -1);
  assert.strictEqual(R.SETTINGS_DEFAULTS.enabled, true);
  assert.strictEqual(R.SETTINGS_DEFAULTS.safeMode, true);
});

console.log("\nAll " + checked + " test groups passed.");
