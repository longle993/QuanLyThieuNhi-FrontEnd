import React, { useEffect, useId, useState } from "react";
import { vietnamInput } from "./checkinOpsApi";
import { reportPath } from "./checkinReports.js";

const who = (row) => [row.saintName, row.fullName].filter(Boolean).join(" ");
const group = (row) => row.personType === "Catechist" ? "Giáo lý viên" : "Thiếu nhi";
const time = (value) => vietnamInput(value).replace("T", " ") || "—";
const attendanceColumns = [
  ["Họ tên", who], ["Đối tượng", group], ["Số buổi", (row) => row.expected],
  ["Có mặt", (row) => row.present], ["Vắng", (row) => row.absent],
];
const timingColumns = [
  ["Ngày", (row) => row.date], ["Lớp", (row) => row.className], ["Họ tên", who], ["Đối tượng", group],
  ["Giờ vào", (row) => time(row.inAtUtc)], ["Giờ ra", (row) => time(row.outAtUtc)],
  ["Muộn (phút)", (row) => row.lateMinutes], ["Sớm (phút)", (row) => row.earlyMinutes],
  ["Dữ liệu", (row) => row.adjusted ? "Đã chỉnh" : "Ghi nhận ban đầu"],
];

function Filter({ label, value, onChange, type, children }) {
  const id = useId();
  return <div className="ops-field">
    <label htmlFor={id}>{label}</label>
    {type ? <input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} />
      : <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>{children}</select>}
  </div>;
}

export default function CheckInReports({ api, year, classId, revision }) {
  const current = vietnamInput(new Date()).slice(0, 10);
  const initial = current < year.startDate ? year.startDate : current > year.endDate ? year.endDate : current;
  const [kind, setKind] = useState("attendance");
  const [filters, setFilters] = useState({ fromDate: initial, untilDate: initial, personType: "", violation: "" });
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ loading: true });
  const [queryRevision, setQueryRevision] = useState(0);
  const timing = kind === "timing";
  const valid = filters.fromDate && filters.untilDate && filters.fromDate <= filters.untilDate;
  const path = valid ? reportPath(kind, { ...filters, yearId: year.id, classId }, page) : null;
  useEffect(() => {
    if (!path) return undefined;
    let active = true;
    setState({ path, loading: true });
    api(path).then(
      (data) => { if (active) setState({ path, data }); },
      (error) => { if (active) setState({ path, error: error.message }); },
    );
    return () => { active = false; };
  }, [api, path, revision, queryRevision]);

  const update = (key, value) => {
    setFilters((old) => ({ ...old, [key]: value }));
    setPage(1);
  };
  const { data, loading, error } = state.path === path ? state : { loading: !!path };
  const columns = timing ? timingColumns : attendanceColumns;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const title = useId();
  return <section className="ops-card" aria-labelledby={title}>
    <h2 id={title}>Báo cáo điểm danh</h2>
    <div className="ops-form">
      <Filter label="Loại báo cáo" value={kind} onChange={(value) => { setKind(value); setPage(1); }}>
        <option value="attendance">Chuyên cần</option><option value="timing">Đi muộn và về sớm</option>
      </Filter>
      <Filter label="Báo cáo từ ngày" type="date" value={filters.fromDate} onChange={(value) => update("fromDate", value)} />
      <Filter label="Báo cáo đến hết ngày" type="date" value={filters.untilDate} onChange={(value) => update("untilDate", value)} />
      <Filter label="Nhóm trong báo cáo" value={filters.personType} onChange={(value) => update("personType", value)}>
        <option value="">Tất cả</option><option value="Student">Thiếu nhi</option><option value="Catechist">Giáo lý viên</option>
      </Filter>
      {timing && <Filter label="Vi phạm" value={filters.violation} onChange={(value) => update("violation", value)}>
        <option value="">Muộn hoặc sớm</option><option value="late">Đi muộn</option><option value="early">Về sớm</option>
      </Filter>}
      <button type="button" disabled={!valid || !!loading} onClick={() => setQueryRevision((value) => value + 1)}>Tải lại báo cáo</button>
    </div>
    <p>{classId ? "Phạm vi: lớp đã chọn." : "Phạm vi: tất cả lớp được phép trong năm học."}</p>
    {!valid && <p role="alert">Chọn khoảng ngày hợp lệ.</p>}
    {valid && loading && <p role="status">Đang tải báo cáo…</p>}
    {valid && error && <p role="alert">{error}</p>}
    {valid && data && <>
      <p role="status">{timing
        ? data.total + " lượt · " + data.totalLateMinutes + " phút muộn · " + data.totalEarlyMinutes + " phút về sớm"
        : data.total + " người · " + data.expected + " lượt dự kiến · " + data.present + " có mặt · " + data.absent + " vắng"}</p>
      {data.items.length ? <div className="ops-report-table"><table>
        <thead><tr>{columns.map(([label]) => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{data.items.map((row) => <tr key={[row.sessionId, row.personType, row.personId].join(":")}>
          {columns.map(([label, read]) => <td key={label}>{read(row)}</td>)}
        </tr>)}</tbody>
      </table></div> : <p>Không có kết quả trong phạm vi đã chọn.</p>}
      <div className="ops-form">
        <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Trang trước</button>
        <span>Trang {page}/{pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Trang sau</button>
      </div>
    </>}
  </section>;
}
