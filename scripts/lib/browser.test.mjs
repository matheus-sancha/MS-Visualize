import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { chromePath } from "./browser.mjs";

const outcome = (fn) => {
  try {
    return fn();
  } catch (e) {
    return e.message;
  }
};

describe("chromePath — the one browser setting, CHROME_PATH", () => {
  it("uses the executable CHROME_PATH names", () => {
    assert.equal(chromePath({ CHROME_PATH: process.execPath }), process.execPath);
  });

  it("names the setting when CHROME_PATH points to a missing file", () => {
    assert.throws(() => chromePath({ CHROME_PATH: "/no/such/chrome" }), /CHROME_PATH.*\/no\/such\/chrome/);
  });

  it("falls back to the cloud container's Chromium when CHROME_PATH is unset or empty", () => {
    // Where that Chromium is installed it is returned; elsewhere the error names both it and the setting.
    const fallback = /^\/opt\/pw-browsers\/chromium$|CHROME_PATH.*\/opt\/pw-browsers\/chromium/;
    assert.match(outcome(() => chromePath({})), fallback);
    assert.match(outcome(() => chromePath({ CHROME_PATH: "" })), fallback);
  });
});
