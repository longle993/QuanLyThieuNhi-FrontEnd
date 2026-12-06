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

test("sends profile CRUD to controller routes with the Web CSRF token", async () => {
  const calls = [];
  const api = createOpsClient(async (url, options) => {
    calls.push([url, options.headers["X-CSRF-TOKEN"]]);
    return Response.json(url.endsWith("/csrf") ? { requestToken: "token" } : { data: [] });
  });
  await api("/api/ThieuNhi?yearId=year");
  await api("/api/GiaoLyVien/person", { method: "PUT", body: {} });
  assert.deepEqual(calls, [
    ["/api/ThieuNhi?yearId=year", undefined],
    ["/api/checkin-ops/auth/csrf", undefined],
    ["/api/GiaoLyVien/person", "token"],
  ]);
});

test("school year CRUD uses the controller envelope and CSRF", async () => {
  const { loadSchoolYears, schoolYearCrudPath } = await import("./checkinOpsApi.js");
  const calls = [];
  const rows = [{ id: "year", tenNamHoc: "Năm học" }];
  const api = createOpsClient(async (url, options) => {
    calls.push([url, options.method, options.headers["X-CSRF-TOKEN"]]);
    if (url.endsWith("/csrf")) return Response.json({ requestToken: "token" });
    return Response.json({ succeeded: true, data: rows, errors: [] });
  });
  assert.deepEqual(await loadSchoolYears(api), rows);
  await api(schoolYearCrudPath, { method: "POST", body: {} });
  await api(schoolYearCrudPath + "/year", { method: "PUT", body: {} });
  await api(schoolYearCrudPath + "/year", { method: "DELETE" });
  assert.deepEqual(calls, [
    ["/api/NamHoc", "GET", undefined],
    ["/api/checkin-ops/auth/csrf", "GET", undefined],
    ["/api/NamHoc", "POST", "token"],
    ["/api/NamHoc/year", "PUT", "token"],
    ["/api/NamHoc/year", "DELETE", "token"],
  ]);
});

test("school year bulk preview and delete use the controller routes and CSRF", async () => {
  const { submitCatalogBulkDelete } = await import("./checkinOpsApi.js");
  const calls = [];
  const ids = ["year-one", "year-two"];
  const preview = { canDelete: true, items: ids.map((id) => ({ id })) };
  const api = createOpsClient(async (url, options) => {
    calls.push([url, options.method, options.headers["X-CSRF-TOKEN"], options.body]);
    if (url.endsWith("/csrf")) return Response.json({ requestToken: "token" });
    return url.endsWith("/preview") ? Response.json(preview) : new Response(null, { status: 204 });
  });
  assert.deepEqual(await submitCatalogBulkDelete(api, "years", ids, false), preview);
  await submitCatalogBulkDelete(api, "years", ids, true);
  await submitCatalogBulkDelete(api, "classes", ["class"], false);
  assert.deepEqual(calls, [
    ["/api/checkin-ops/auth/csrf", "GET", undefined, undefined],
    ["/api/NamHoc/bulk/preview", "POST", "token", JSON.stringify({ ids })],
    ["/api/NamHoc/bulk/delete", "POST", "token", JSON.stringify({ ids })],
    ["/api/checkin-ops/catalog-admin/classes/bulk/preview", "POST", "token", JSON.stringify({ ids: ["class"] })],
  ]);
});

test("sends FormData unchanged, forwards idempotency and reads workbook downloads", async () => {
  const file = new FormData();
  file.append("file", new Blob(["workbook"]), "demo.xlsx");
  const api = createOpsClient(async (url, options) => {
    if (url.endsWith("/csrf")) return Response.json({ requestToken: "token" });
    if (options.method === "POST") {
      assert.equal(url, "/api/ThieuNhi/import?templateId=002&namHocId=year");
      assert.equal(options.body, file);
      assert.equal(options.headers["Content-Type"], undefined);
      assert.equal(options.headers["Idempotency-Key"], "request");
      assert.equal(options.headers["X-CSRF-TOKEN"], "token");
      return Response.json({ data: { created: 1 } });
    }
    assert.equal(url, "/api/ThieuNhi/export?templateId=002&namHocId=year&lopId=class");
    return new Response("workbook");
  });
  await api("/api/ThieuNhi/import?templateId=002&namHocId=year", { method: "POST", body: file, headers: { "Idempotency-Key": "request" } });
  assert.equal(await (await api("/api/ThieuNhi/export?templateId=002&namHocId=year&lopId=class", { blob: true })).text(), "workbook");
});
