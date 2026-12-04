const pageSize = 25;

export function reportPath(kind, filters, page) {
  const { yearId, classId, fromDate, untilDate, personType, violation } = filters;
  const query = new URLSearchParams({ yearId, fromDate, untilDate, page, pageSize });
  if (classId) query.set("classId", classId);
  if (personType) query.set("personType", personType);
  if (kind === "timing" && violation) query.set("violation", violation);
  return "/reports/" + kind + "?" + query.toString();
}
