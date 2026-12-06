const prefix = "/api/checkin-ops";

export const schoolYearCrudPath = "/api/NamHoc";

export async function loadSchoolYears(api) {
  const result = await api(schoolYearCrudPath);
  return result.data;
}

export function submitCatalogBulkDelete(api, resource, ids, commit) {
  const path = resource === "years" ? schoolYearCrudPath : "/catalog-admin/" + resource;
  return api(path + "/bulk/" + (commit ? "delete" : "preview"), { method: "POST", body: { ids } });
}

export function createOpsClient(fetcher = fetch) {
  let csrf;
  async function send(path, { method = "GET", body, headers: extraHeaders = {}, blob = false } = {}) {
    const headers = { ...extraHeaders };
    const multipart = body instanceof FormData;
    const writes = method !== "GET";
    if (writes) {
      csrf ??= (await send("/auth/csrf")).requestToken;
      headers["X-CSRF-TOKEN"] = csrf;
    }
    if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";

    const response = await fetcher(path.startsWith("/api/") ? path : prefix + path, {
      method, headers, credentials: "same-origin",
      ...(body !== undefined ? { body: multipart ? body : JSON.stringify(body) } : {}),
    });
    if (response.status === 204) return null;
    if (response.ok && blob) return response.blob();
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 400 || response.status === 401) csrf = undefined;
      const fallback = response.status === 403 ? "Bạn không có quyền thực hiện thao tác." : "Không xử lý được yêu cầu.";
      throw Object.assign(new Error(data?.errors?.[0]?.message || data?.title || data?.message || fallback), { status: response.status, data: data?.data });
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
