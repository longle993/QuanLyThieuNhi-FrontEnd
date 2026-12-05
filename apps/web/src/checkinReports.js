const pageSize = 25;

export function reportPath(kind, filters, page) {
  const { yearId, classId, fromDate, untilDate, personType, violation } = filters;
  const query = new URLSearchParams({ yearId, fromDate, untilDate, page, pageSize });
  if (classId) query.set("classId", classId);
  if (personType) query.set("personType", personType);
  if (kind === "timing" && violation) query.set("violation", violation);
  return "/reports/" + kind + "?" + query.toString();
}

export function reportCsv(headers, rows) {
  const quote = (value) => {
    const text = String(value ?? "");
    const safe = /^[\t\r\n]|^[\s\uFEFF]*[=+@-]/u.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return "\uFEFF" + [headers, ...rows].map((row) => row.map(quote).join(",")).join("\r\n");
}
