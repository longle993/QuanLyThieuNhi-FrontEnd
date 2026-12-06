import assert from "node:assert/strict";
import test from "node:test";
import { createOpsClient } from "./checkinOpsApi.js";
import config from "../vite.config.js";

test("class catalog and student class picker receive rows from the canonical class API", async () => {
  const { loadClasses } = await import("./classCatalogApi.js");
  const rows = [{ id: "class", tenLop: "Lớp", namHocId: "year" }];
  const paths = [];
  const api = createOpsClient(async (path) => {
    paths.push(path);
    return Response.json({ succeeded: true, data: rows, errors: [] });
  });

  assert.deepEqual(await loadClasses(api, "year"), rows);
  assert.deepEqual(await loadClasses(api), rows);
  assert.deepEqual(paths, ["/api/Lop?namHocId=year", "/api/Lop"]);
});

test("dev and preview direct the canonical class API to QuanLyThieuNhi", () => {
  for (const environment of ["server", "preview"]) {
    const proxy = config[environment].proxy;
    const target = (path) => Object.entries(proxy).find(([pattern]) =>
      pattern.startsWith("^") ? new RegExp(pattern).test(path) : path.startsWith(pattern))?.[1].target;
    assert.equal(target("/api/Lop?namHocId=year"), target("/api/checkin-ops/auth/csrf"), environment);
    assert.equal(target("/api/Lop/class"), target("/api/checkin-ops/auth/csrf"), environment);
  }
});

test("class writes and bulk operations send a CSRF token", async () => {
  const requests = [];
  const api = createOpsClient(async (path, options) => {
    requests.push([path, options.method, options.headers["X-CSRF-TOKEN"]]);
    if (path.endsWith("/csrf")) return Response.json({ requestToken: "token" });
    return new Response(null, { status: 204 });
  });

  await api("/api/Lop", { method: "POST", body: {} });
  await api("/api/Lop/class", { method: "PUT", body: {} });
  await api("/api/Lop/class", { method: "DELETE" });
  await api("/catalog-admin/classes/bulk/delete", { method: "POST", body: { ids: ["class"] } });
  assert.deepEqual(requests, [
    ["/api/checkin-ops/auth/csrf", "GET", undefined],
    ["/api/Lop", "POST", "token"],
    ["/api/Lop/class", "PUT", "token"],
    ["/api/Lop/class", "DELETE", "token"],
    ["/api/checkin-ops/catalog-admin/classes/bulk/delete", "POST", "token"],
  ]);
});

test("class Excel uses controller routes, the school year query, and protected multipart writes", async () => {
  const { classExcelScope } = await import("./classCatalogApi.js");
  assert.equal(typeof classExcelScope, "function", "The class Excel caller must use the controller scope.");
  const { path, yearQuery } = classExcelScope("year");
  const requests = [];
  const form = new FormData();
  form.append("file", new Blob(["workbook"]), "classes.xlsx");
  const api = createOpsClient(async (url, options) => {
    requests.push([url, options.method, options.headers["X-CSRF-TOKEN"], options.headers["Idempotency-Key"]]);
    if (url.endsWith("/csrf")) return Response.json({ requestToken: "token" });
    if (options.method === "POST") {
      assert.equal(options.body, form);
      assert.equal(options.headers["Content-Type"], undefined);
      return Response.json({ succeeded: true, data: { created: 1 }, errors: [] });
    }
    return new Response("xlsx");
  });

  const scope = { templateId: "003", ...yearQuery };
  const query = (fields) => "?" + new URLSearchParams(fields);
  const template = await api(path + "/import/template?templateId=003", { blob: true });
  const preview = await api(path + "/import/validate" + query({ ...scope, mode: "Skip" }), { method: "POST", body: form });
  const commit = await api(path + "/import" + query({ ...scope, mode: "Skip" }),
    { method: "POST", body: form, headers: { "Idempotency-Key": "class-import" } });
  const exported = await api(path + "/export" + query({ ...scope, phanNganh: "AuNhi", status: "Active" }), { blob: true });

  assert.equal(await template.text(), "xlsx");
  assert.equal(await exported.text(), "xlsx");
  assert.equal(preview.data.created, 1);
  assert.equal(commit.data.created, 1);
  assert.deepEqual(requests, [
    ["/api/Lop/import/template?templateId=003", "GET", undefined, undefined],
    ["/api/checkin-ops/auth/csrf", "GET", undefined, undefined],
    ["/api/Lop/import/validate?templateId=003&namHocId=year&mode=Skip", "POST", "token", undefined],
    ["/api/Lop/import?templateId=003&namHocId=year&mode=Skip", "POST", "token", "class-import"],
    ["/api/Lop/export?templateId=003&namHocId=year&phanNganh=AuNhi&status=Active", "GET", undefined, undefined],
  ]);
});
