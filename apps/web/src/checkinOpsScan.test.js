import test from "node:test";
import assert from "node:assert/strict";
import { newScan, cardPath, canScan, scanGroups, shouldRetryScan } from "./checkinOpsScan.js";

const student = scanGroups.find((group) => group.type === "Student");
const catechist = scanGroups.find((group) => group.type === "Catechist");

test("scan requests preserve the user's chosen group for native and legacy codes", () => {
  assert.deepEqual(newScan("abc", student, " A67D22B9174D480EB621D7F52EE90958 ", "Barcode", () => "request-id"), {
    path: "/sessions/abc/students/check-ins",
    body: { credential: "A67D22B9174D480EB621D7F52EE90958", method: "Barcode", clientRequestId: "request-id" },
  });
  for (const credential of ["CG1-EXAMPLE-OLD-TEACHER", "e".repeat(64)]) {
    const result = newScan("abc", catechist, credential, "QR", () => "teacher-request");
    assert.equal(result.path, "/sessions/abc/catechists/check-ins");
    assert.equal(result.body.credential, credential);
  }
  assert.throws(() => newScan("abc", student, "   ", "QR"), /mã thẻ hợp lệ/);
});

test("teacher scanning needs an additional grant and prints through a scoped route", () => {
  const permissions = ["BUOI_DIEM_DANH:CHECK_IN"];
  assert.equal(canScan({ permissions }, student), true);
  assert.equal(canScan({ permissions }, catechist), false);
  assert.equal(canScan({ permissions: [...permissions, "BUOI_DIEM_DANH:CHECK_IN_CATECHIST"] }, catechist), true);
  assert.equal(cardPath("session", catechist, "person"), "/sessions/session/cards/Catechist/person/qr");
});

test("transport and 5xx errors are retriable while explicit conflicts and invalid inputs are final", () => {
  assert.equal(shouldRetryScan(new Error("Network lost")), true);
  assert.equal(shouldRetryScan({ status: 500 }), true);
  assert.equal(shouldRetryScan({ status: 400 }), false);
  assert.equal(shouldRetryScan({ status: 403 }), false);
  assert.equal(shouldRetryScan({ status: 409 }), false);
});
