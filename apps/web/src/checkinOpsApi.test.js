import test from "node:test";
import assert from "node:assert/strict";
import { createOpsClient, utcFromVietnamInput, vietnamInput } from "./checkinOpsApi.js";

test("converts Vietnam wall time and handles ISO offset timestamps", () => {
  assert.equal(utcFromVietnamInput("2026-12-04T07:15"), "2026-12-04T00:15:00.000Z");
  assert.equal(vietnamInput("2026-12-04T00:15:00+00:00"), "2026-12-04T07:15");
  assert.equal(vietnamInput(null), "");
  const original = "2026-12-04T00:15:37.124+00:00";
  assert.equal(utcFromVietnamInput(vietnamInput(original), original), original);
});

test("refreshes the CSRF token across cookie sign-in and sends it only on writes", async () => {
  const calls = [];
  let issued = 0;
  const api = createOpsClient(async (url, options) => {
    calls.push({ url, options });
    const data = url.endsWith("/csrf") ? { requestToken: String(++issued) } : { ok: true };
    return new Response(JSON.stringify(data));
  });
  await api("/auth/login", { method: "POST", body: { email: "test@example.test", password: "test" } });
  await api("/sessions/generate", { method: "POST", body: {} });
  await api("/sessions");
  assert.deepEqual(calls.map(({ url, options }) => [url, options.headers["X-CSRF-TOKEN"]]), [
    ["/api/checkin-ops/auth/csrf", undefined],
    ["/api/checkin-ops/auth/login", "1"],
    ["/api/checkin-ops/auth/csrf", undefined],
    ["/api/checkin-ops/sessions/generate", "2"],
    ["/api/checkin-ops/sessions", undefined],
  ]);
});

test("preserves conflict status and API message", async () => {
  const api = createOpsClient(async () =>
    new Response(JSON.stringify({ title: "Dữ liệu đã đổi." }), { status: 409 }),
  );
  await assert.rejects(api("/sessions"), { message: "Dữ liệu đã đổi.", status: 409 });
});

test("sends FormData unchanged, forwards idempotency and reads workbook downloads", async () => {
  const file = new FormData();
  file.append("file", new Blob(["workbook"]), "demo.xlsx");
  const api = createOpsClient(async (url, options) => {
    if (url.endsWith("/csrf")) return Response.json({ requestToken: "token" });
    if (options.method === "POST") {
      assert.equal(options.body, file);
      assert.equal(options.headers["Content-Type"], undefined);
      assert.equal(options.headers["Idempotency-Key"], "request");
      assert.equal(options.headers["X-CSRF-TOKEN"], "token");
      return Response.json({ data: { created: 1 } });
    }
    return new Response("workbook");
  });
  await api("/catalog-admin/classes/import", { method: "POST", body: file, headers: { "Idempotency-Key": "request" } });
  assert.equal(await (await api("/catalog-admin/classes/export", { blob: true })).text(), "workbook");
});
