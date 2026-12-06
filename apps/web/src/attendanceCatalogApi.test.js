import assert from "node:assert/strict";
import test from "node:test";
import config from "../vite.config.js";

test("loads the catalog from its resource controllers and skips people until a class is selected", async () => {
  const { loadAttendanceCatalog } = await import("./attendanceCatalogApi.js");
  const paths = [];
  const api = async (path) => {
    paths.push(path);
    return [{ path }];
  };
  const empty = await loadAttendanceCatalog(api, "yearId=year&onDate=2026-12-07");
  assert.deepEqual(paths, ["/api/NamHoc/attendance", "/api/Lop/attendance?yearId=year"]);
  assert.deepEqual(empty.students, []);
  assert.deepEqual(empty.catechists, []);

  paths.length = 0;
  const selected = await loadAttendanceCatalog(api, "yearId=year&classId=class&onDate=2026-12-07");
  const query = "yearId=year&classId=class&onDate=2026-12-07";
  assert.deepEqual(paths, [
    "/api/NamHoc/attendance",
    "/api/Lop/attendance?yearId=year",
    "/api/ThieuNhi/attendance?" + query,
    "/api/GiaoLyVien/attendance?" + query,
  ]);
  assert.deepEqual(selected, {
    years: [{ path: paths[0] }],
    classes: [{ path: paths[1] }],
    students: [{ path: paths[2] }],
    catechists: [{ path: paths[3] }],
  });
});

test("routes attendance resources and dashboard to the CheckIn API in dev and preview", () => {
  for (const environment of ["server", "preview"]) {
    const proxy = config[environment].proxy;
    const target = (path) => Object.entries(proxy).find(([pattern]) =>
      pattern.startsWith("^") ? new RegExp(pattern).test(path) : path.startsWith(pattern))?.[1].target;
    for (const path of ["/api/NamHoc/attendance", "/api/Lop/attendance?yearId=year",
      "/api/GiaoLyVien/attendance", "/api/ThieuNhi/attendance", "/api/Dashboard/layout"])
      assert.equal(target(path), target("/api/checkin-ops/auth/csrf"));
  }
});
