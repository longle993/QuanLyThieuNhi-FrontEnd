const prefix = "/api/checkin-ops";

export function createOpsClient(fetcher = fetch) {
  let csrf;
  async function send(path, { method = "GET", body } = {}) {
    const headers = {};
    const writes = method !== "GET";
    if (writes) {
      csrf ??= (await send("/auth/csrf")).requestToken;
      headers["X-CSRF-TOKEN"] = csrf;
    }
    if (body !== undefined) headers["Content-Type"] = "application/json";

    const response = await fetcher(prefix + path, {
      method, headers, credentials: "same-origin",
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 400 || response.status === 401) csrf = undefined;
      const fallback = response.status === 403 ? "Bạn không có quyền thực hiện thao tác." : "Không xử lý được yêu cầu.";
      throw Object.assign(new Error(data?.title || data?.message || fallback), { status: response.status });
    }
    if (path === "/auth/login" || path === "/auth/logout") csrf = undefined;
    return data;
  }
  return send;
}

const vietnamZone = "Asia/Ho_Chi_Minh";
const dateTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: vietnamZone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function vietnamInput(value) {
  return value ? dateTime.format(new Date(value)).replace(" ", "T") : "";
}

export function utcFromVietnamInput(value, original) {
  if (original && value === vietnamInput(original)) return original;
  return value ? new Date(value + ":00+07:00").toISOString() : null;
}
