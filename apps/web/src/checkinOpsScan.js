const attendance = "BUOI_DIEM_DANH";

export const scanGroups = [
  { type: "Student", label: "Thiếu nhi", route: "students", enabled: "studentAttendanceEnabled", functionId: "THIEUNHI" },
  { type: "Catechist", label: "Giáo lý viên", route: "catechists", enabled: "catechistAttendanceEnabled", functionId: "GIAO_LY_VIEN" },
];

export function hasGrant(user, functionId, action) {
  return user?.permissions?.includes(functionId + ":" + action) === true;
}

export function canScan(user, group) {
  return hasGrant(user, attendance, "CHECK_IN") &&
    (group.type === "Student" || hasGrant(user, attendance, "CHECK_IN_CATECHIST"));
}

export function newScan(sessionId, group, value, method, makeRequestId = () => crypto.randomUUID()) {
  const credential = value.trim();
  if (!credential || credential.length > 512 || !["QR", "Barcode"].includes(method))
    throw new Error("Nhập mã thẻ hợp lệ trước khi ghi nhận.");

  return {
    path: "/sessions/" + encodeURIComponent(sessionId) + "/" + group.route + "/check-ins",
    body: { credential, clientRequestId: makeRequestId(), method },
  };
}

export function cardPath(sessionId, group, personId) {
  return "/sessions/" + encodeURIComponent(sessionId) + "/cards/" + group.type + "/" + encodeURIComponent(personId) + "/qr";
}

export function shouldRetryScan(error) {
  return !error.status || error.status >= 500;
}
