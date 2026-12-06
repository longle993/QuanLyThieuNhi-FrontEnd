const classPath = "/api/Lop";

export async function loadClasses(api, yearId) {
  const query = yearId ? "?namHocId=" + encodeURIComponent(yearId) : "";
  const response = await api(classPath + query);
  return response.data;
}

export function classExcelScope(yearId) {
  return { path: classPath, yearQuery: { namHocId: yearId } };
}
