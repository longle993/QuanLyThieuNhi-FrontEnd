export async function loadAttendanceCatalog(api, query) {
  const scope = new URLSearchParams(query);
  const yearId = scope.get("yearId");
  const classId = scope.get("classId");
  const classQuery = yearId ? "?" + new URLSearchParams({ yearId }) : "";
  const peopleQuery = yearId && classId ? "?" + scope : null;
  const [years, classes, students, catechists] = await Promise.all([
    api("/api/NamHoc/attendance"),
    api("/api/Lop/attendance" + classQuery),
    peopleQuery ? api("/api/ThieuNhi/attendance" + peopleQuery) : [],
    peopleQuery ? api("/api/GiaoLyVien/attendance" + peopleQuery) : [],
  ]);
  return { years, classes, students, catechists };
}
