import React, { useEffect, useState } from "react";
import { classExcelScope, loadClasses } from "./classCatalogApi.js";
import { loadSchoolYears, schoolYearCrudPath, submitCatalogBulkDelete } from "./checkinOpsApi.js";

const resources = {
  years: { label: "Năm học", permission: "NAM_HOC", fields: ["tenNamHoc", "tuNgay", "denNgay"] },
  classes: { label: "Lớp", permission: "LOP", template: "003", fields: ["tenLop", "phanNganh"] },
  students: { label: "Thiếu nhi", permission: "THIEUNHI", template: "002",
    fields: ["tenThanh", "hoTenDem", "ten", "ngaySinh", "gioiTinh", "lopId", "soDienThoaiPhuHuynh"] },
  catechists: { label: "Giáo lý viên", permission: "GIAO_LY_VIEN", template: "001",
    fields: ["tenThanh", "hoTenDem", "ten", "ngaySinh", "gioiTinh"] },
};
const labels = {
  tenNamHoc: "Tên năm học", tuNgay: "Từ ngày", denNgay: "Đến ngày", tenLop: "Tên lớp",
  phanNganh: "Phân ngành", tenThanh: "Tên thánh", hoTenDem: "Họ tên đệm", ten: "Tên",
  ngaySinh: "Ngày sinh", gioiTinh: "Giới tính", lopId: "Lớp", soDienThoaiPhuHuynh: "Điện thoại phụ huynh",
};
const branches = ["Chiên Con", "Ấu Nhi", "Thiếu Nhi", "Nghĩa Sĩ", "Hiệp Sĩ"];
const dates = new Set(["tuNgay", "denNgay", "ngaySinh"]);
const phone = "soDienThoaiPhuHuynh";
const rowTitle = (row) => row.tenNamHoc || row.tenLop || [row.tenThanh, row.hoTenDem, row.ten].filter(Boolean).join(" ");
const params = (values) => {
  const query = new URLSearchParams(Object.entries(values).filter(([, value]) => value !== "" && value != null));
  return query.size ? "?" + query.toString() : "";
};

function Editor({ resource, row, yearId, classId, classes, save, close, busy }) {
  const config = resources[resource];
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(config.fields.map((field) => {
      const value = String(form.get(field) ?? "").trim();
      return [field, field === "phanNganh" || field === "gioiTinh" ? Number(value) : value];
    }));
    if (resource === "classes") body.namHocId = row?.namHocId || yearId;
    await save(row?.id, body);
  }

  return <form className="ops-form" onSubmit={submit}>
    {config.fields.map((field) => <label key={field} className="ops-field">{labels[field]}
      {field === "phanNganh" || field === "gioiTinh" || field === "lopId"
        ? <select name={field} defaultValue={row?.[field] ?? (field === "lopId" ? classId : "")} required>
          <option value="">Chọn</option>
          {field === "phanNganh" && branches.map((branch, index) => <option value={index + 1} key={branch}>{branch}</option>)}
          {field === "gioiTinh" && <><option value="1">Nam</option><option value="2">Nữ</option></>}
          {field === "lopId" && classes.map((item) => <option value={item.id} key={item.id}>{item.tenLop}</option>)}
        </select>
        : <input name={field} type={dates.has(field) ? "date" : field === phone ? "tel" : "text"}
          defaultValue={row?.[field] || ""} maxLength={field === phone ? 20 : 50} required={field !== phone} />}
    </label>)}
    <button type="submit" disabled={busy}>Lưu</button>
    <button type="button" disabled={busy} onClick={close}>Hủy</button>
  </form>;
}

function ExcelTools({ api, path, resource, yearId, classId, can, onChanged }) {
  const config = resources[resource];
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState("Skip");
  const [branch, setBranch] = useState("");
  const [status, setStatus] = useState("");
  const [preview, setPreview] = useState(null);
  const [committed, setCommitted] = useState(false);
  const [key, setKey] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const enabled = resource === "catechists" || Boolean(yearId);
  const canImport = can(resource, "IMPORT");
  const canExport = can(resource, "EXPORT");
  if (!config.template || (!canImport && !canExport)) return null;

  const classScope = resource === "classes" ? classExcelScope(yearId) : null;
  const excelPath = classScope?.path ?? path;
  const yearQuery = classScope?.yearQuery ?? (resource === "students" ? { namHocId: yearId } : {});
  const scope = { templateId: config.template, ...yearQuery };
  async function download(template) {
    setBusy(true);
    setNote("");
    try {
      const query = params(template ? { templateId: config.template } : {
        ...scope, lopId: resource === "students" ? classId : null, phanNganh: branch, status,
      });
      const blob = await api(excelPath + (template ? "/import/template" : "/export") + query, { blob: true });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = config.template + (template ? "-mau-nhap.xlsx" : "-danh-sach.xlsx");
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { setNote(error.message); }
    finally { setBusy(false); }
  }

  function reset() {
    setPreview(null);
    setCommitted(false);
    setKey(null);
    setNote("");
  }

  async function upload(commit) {
    setBusy(true);
    setNote("");
    const requestKey = key || crypto.randomUUID();
    setKey(requestKey);
    const body = new FormData();
    body.append("file", file);
    try {
      const response = await api(excelPath + (commit ? "/import" : "/import/validate") + params({ ...scope, mode }),
        { method: "POST", body, headers: commit ? { "Idempotency-Key": requestKey } : {} });
      setPreview(response.data);
      if (commit && response.data.committed) {
        setCommitted(true);
        onChanged();
      }
    } catch (error) {
      if (error.data) setPreview(error.data);
      setNote(error.message);
    } finally { setBusy(false); }
  }

  return <details>
    <summary>Nhập và xuất Excel</summary>
    {!enabled && <p>Chọn năm học để sử dụng Excel.</p>}
    <div className="ops-form">
      {canImport && <button type="button" disabled={!enabled || busy} onClick={() => download(true)}>Tải mẫu nhập</button>}
      {canExport && <>
        {resource !== "catechists" && <label className="ops-field">Phân ngành xuất
          <select value={branch} onChange={(event) => setBranch(event.target.value)}>
            <option value="">Tất cả</option>
            {branches.map((name, index) => <option value={index + 1} key={name}>{name}</option>)}
          </select>
        </label>}
        <label className="ops-field">Trạng thái xuất<select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Tất cả</option><option value="1">Hoạt động</option><option value="0">Ngưng hoạt động</option>
        </select></label>
        <button type="button" disabled={!enabled || busy} onClick={() => download(false)}>Xuất danh sách</button>
      </>}
    </div>
    {canImport && <div className="ops-form">
      <label className="ops-field">Tệp Excel<input type="file" accept=".xlsx" disabled={!enabled || busy}
        onChange={(event) => { setFile(event.target.files[0] || null); reset(); }} /></label>
      <label className="ops-field">Bản ghi trùng<select disabled={busy} value={mode} onChange={(e) => { setMode(e.target.value); reset(); }}>
        <option value="Skip">Bỏ qua</option>
        {can(resource, "DELETE") && <option value="Replace">Thay thế</option>}
      </select></label>
      <button type="button" disabled={!enabled || !file || busy} onClick={() => upload(false)}>Kiểm tra</button>
      <button type="button" disabled={!file || !preview || preview.errors > 0 || committed || busy}
        onClick={() => upload(true)}>Xác nhận nhập</button>
    </div>}
    {note && <p role="alert">{note}</p>}
    {preview && <>
      <p role="status">{committed ? "Đã nhập. " : ""}Tạo {preview.created} · Thay thế {preview.replaced} · Bỏ qua {preview.skipped} · Lỗi {preview.errors}</p>
      <div className="ops-report-table"><table>
        <thead><tr><th>Dòng</th><th>Kết quả</th><th>Lý do</th></tr></thead>
        <tbody>{preview.rows?.map((row) => <tr key={row.row}><td>{row.row}</td>
          <td>{{ create: "Tạo", replace: "Thay thế", skip: "Bỏ qua", error: "Lỗi" }[row.action] || row.action}</td>
          <td>{row.reason}{row.candidateIds?.length > 0 && <small> · {row.candidateIds.join(", ")}</small>}</td></tr>)}</tbody>
      </table></div>
    </>}
  </details>;
}

export default function CheckInOpsCatalog({ api, user, yearId, classId, onChanged }) {
  const can = (resource, action) => user?.permissions?.includes(resources[resource].permission + ":" + action);
  const available = Object.keys(resources).filter((resource) => ["VIEW", "IMPORT", "EXPORT"].some((action) => can(resource, action)));
  const [selected, setSelected] = useState("");
  const resource = available.includes(selected) ? selected : available[0];
  if (!resource) return null;

  return <section className="ops-card">
    <h2>Danh mục</h2>
    <label className="ops-field">Danh mục<select value={resource} onChange={(event) => setSelected(event.target.value)}>
      {available.map((option) => <option key={option} value={option}>{resources[option].label}</option>)}
    </select></label>
    <CatalogTable key={[resource, yearId, classId].join(":")} {...{ api, resource, yearId, classId, onChanged, can }} />
  </section>;
}

function CatalogTable({ api, resource, yearId, classId, onChanged, can }) {
  const path = "/catalog-admin/" + resource;
  const profilePath = resource === "students" ? "/api/ThieuNhi" : resource === "catechists" ? "/api/GiaoLyVien" : null;
  const crudPath = resource === "years" ? schoolYearCrudPath : resource === "classes" ? "/api/Lop" : profilePath ?? path;
  const [rows, setRows] = useState(null);
  const [classes, setClasses] = useState([]);
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [search, setSearch] = useState("");
  const [selection, setSelection] = useState([]);
  const [preview, setPreview] = useState(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canView = can(resource, "VIEW");
  const canViewClasses = can("classes", "VIEW");

  useEffect(() => {
    let active = true;
    const listScope = resource === "students" ? { yearId, classId } : {};
    if (canView) {
      setRows(null);
      const load = resource === "classes"
        ? loadClasses(api, yearId)
        : resource === "years" ? loadSchoolYears(api)
        : api(crudPath + params(listScope)).then((result) => result.data);
      load.then(
        (result) => { if (active) setRows(result); },
        (reason) => { if (active) { setRows([]); setError(reason.message); } },
      );
    }
    if (resource === "students" && yearId && canViewClasses)
      loadClasses(api, yearId).then(
        (result) => { if (active) setClasses(result); },
        (reason) => { if (active) setError(reason.message); },
      );
    return () => { active = false; };
  }, [api, crudPath, profilePath, resource, yearId, classId, revision, canView, canViewClasses]);

  function changed() {
    setRevision((value) => value + 1);
    setSelection([]);
    setPreview(null);
    onChanged?.();
  }

  async function write(id, method, body) {
    setBusy(true);
    setError("");
    try {
      await api(crudPath + (id ? "/" + id : ""), { method, body });
      setEditing(null);
      setRemoving(null);
      changed();
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  async function bulkDelete(commit) {
    setBusy(true);
    setError("");
    try {
      const result = await submitCatalogBulkDelete(api, resource, selection, commit);
      if (commit) changed();
      else setPreview(result);
    } catch (reason) {
      setError(reason.message);
      if (commit) setPreview(null);
    } finally { setBusy(false); }
  }

  function toggle(id) {
    setPreview(null);
    setSelection((ids) => ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]);
  }

  const ready = resource === "students" ? Boolean(yearId && classes.length) : resource !== "classes" || Boolean(yearId);
  const filtered = rows?.filter((row) => rowTitle(row).toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi").trim()));

  const pageSize = 25;
  const pageCount = Math.max(1, Math.ceil((filtered?.length ?? 0) / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filtered?.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return <>
    <ExcelTools {...{ api, path: profilePath ?? path, resource, yearId, classId, can }} onChanged={changed} />
    {error && <p role="alert">{error} <button type="button" onClick={() => { setError(""); setRevision((value) => value + 1); }}>Tải lại</button></p>}
    {canView && <>
      <div className="ops-form">
        <label className="ops-field">Tìm theo tên<input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
        {can(resource, "CREATE") && <button disabled={!ready || busy} onClick={() => { setRemoving(null); setEditing({}); }}>Thêm</button>}
      </div>
      {can(resource, "CREATE") && !ready && <p>Chọn năm học có lớp để thêm dữ liệu.</p>}
      {editing && <Editor key={editing.id || "new"} {...{ resource, yearId, classId, classes, busy }}
        row={editing} save={(id, body) => write(id, id ? "PUT" : "POST", body)} close={() => setEditing(null)} />}
      {removing && <div className="ops-notice" role="group" aria-label="Xác nhận xóa">
        <p>Xóa {rowTitle(removing)}?</p>
        <button disabled={busy} onClick={() => write(removing.id, "DELETE")}>Xác nhận xóa</button>{" "}
        <button disabled={busy} onClick={() => setRemoving(null)}>Hủy</button>
      </div>}
      {selection.length > 0 && <div className="ops-form">
        <button disabled={busy} onClick={() => { setEditing(null); setRemoving(null); bulkDelete(false); }}>
          Kiểm tra xóa {selection.length} bản ghi
        </button>
        <button disabled={busy} onClick={() => { setSelection([]); setPreview(null); }}>Bỏ chọn</button>
      </div>}
      {preview && <div className="ops-notice" aria-label="Kiểm tra xóa nhiều bản ghi">
        <ul>{preview.items.map((item) => <li key={item.id}>{item.name}
          {item.reason && <> · {item.reason}</>}</li>)}</ul>
        {preview.canDelete && <button disabled={busy} onClick={() => bulkDelete(true)}>Xác nhận xóa các bản ghi đã chọn</button>}
      </div>}
      {rows === null && <p role="status">Đang tải danh mục…</p>}
      {filtered?.length === 0 && <p>Không có dữ liệu phù hợp.</p>}
      {pageRows?.map((row) => <div className="ops-row" key={row.id}>
        <div>{can(resource, "DELETE") && <input type="checkbox" checked={selection.includes(row.id)}
          disabled={busy || (selection.length === 50 && !selection.includes(row.id))}
          aria-label={`Chọn ${rowTitle(row)}`} onChange={() => toggle(row.id)} />} <strong>{rowTitle(row)}</strong>
          {row.tuNgay && <small>{row.tuNgay} – {row.denNgay}</small>}
          {row.tenPhanNganh && <small>{row.tenPhanNganh}</small>}
          {row.ngaySinh && <small>{row.ngaySinh}</small>}
        </div>
        <div className="ops-actions">
          {can(resource, "UPDATE") && <button disabled={!ready || busy}
            onClick={() => { setRemoving(null); setEditing(row); }}>Sửa</button>}
          {can(resource, "DELETE") && <button disabled={busy}
            onClick={() => { setEditing(null); setRemoving(row); }}>Xóa</button>}
        </div>
      </div>)}
      {pageCount > 1 && <div className="ops-form">
        <button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trang trước</button>
        <span>Trang {currentPage}/{pageCount}</span>
        <button disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Trang sau</button>
      </div>}
    </>}
  </>;
}
