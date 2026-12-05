import test from "node:test";
import assert from "node:assert/strict";
import { opensQuanLyThieuNhiWeb } from "./webBackend.js";

test("validated Web mode opens the new workspace at the home path", () => {
  assert.equal(opensQuanLyThieuNhiWeb("/", "quanlythieunhi"), true);
  assert.equal(opensQuanLyThieuNhiWeb("/", undefined), false);
  assert.equal(opensQuanLyThieuNhiWeb("/checkin-ops/", undefined), true);
  assert.equal(opensQuanLyThieuNhiWeb("/legacy-page", "quanlythieunhi"), false);
});
