export function opensQuanLyThieuNhiWeb(path, mode) {
  const normalized = path.replace(/\/+$/, "");
  return normalized === "/checkin-ops" || (!normalized && mode === "quanlythieunhi");
}
