import test from "node:test";
import assert from "node:assert/strict";
import { reportPath, reportCsv } from "./checkinReports.js";

test("report request includes stable paging and only applicable nonempty filters", () => {
  const filters = { yearId: "y", classId: "", fromDate: "2026-12-01", untilDate: "2026-12-04", personType: "Student", violation: "late" };
  const regular = new URL(reportPath("attendance", filters, 2), "https://example.test");
  assert.equal(regular.pathname, "/reports/attendance");
  assert.equal(regular.searchParams.get("yearId"), "y");
  assert.equal(regular.searchParams.get("page"), "2");
  assert.equal(regular.searchParams.get("pageSize"), "25");
  assert.equal(regular.searchParams.get("personType"), "Student");
  assert.equal(regular.searchParams.has("classId"), false);
  assert.equal(regular.searchParams.has("violation"), false);
  const timing = new URL(reportPath("timing", { ...filters, classId: "c" }, 1), "https://example.test");
  assert.equal(timing.searchParams.get("classId"), "c");
  assert.equal(timing.searchParams.get("violation"), "late");
});

test("exports quoted values and protects formula-like cells", () => {
  assert.equal(reportCsv(["Tên", "Buổi"], [["=1+1", 2], ['An "A"', 0], ["\t+1", null]]),
    '\uFEFF"Tên","Buổi"\r\n"\'=1+1","2"\r\n"An ""A""","0"\r\n"\'\t+1",""');
});