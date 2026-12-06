import React, { useEffect, useId, useState } from "react";
import { createOpsClient, utcFromVietnamInput, vietnamInput } from "./checkinOpsApi";
import CheckInOpsOverview from "./CheckInOpsOverview.jsx";
import CheckInOpsScan from "./CheckInOpsScan.jsx";
import CheckInOpsAdmin from "./CheckInOpsAdmin.jsx";
import CheckInOpsAvatar from "./CheckInOpsAvatar.jsx";
import CheckInOpsCatalog from "./CheckInOpsCatalog.jsx";
import CheckInReports from "./CheckInReports.jsx";
import { loadAttendanceCatalog } from "./attendanceCatalogApi.js";
import "./checkinOps.css";

const api = createOpsClient();
const loadCatalog = (query) => loadAttendanceCatalog(api, query);
const today = () => vietnamInput(new Date()).slice(0, 10);
const asQuery = (values) => new URLSearchParams(Object.entries(values).filter(([, value]) => value)).toString();
const fmt = (value) => vietnamInput(value).replace("T", " ") || "—";
const auditState = (record) => record ? (record.present ? "Có mặt" : "Vắng") + " · " + fmt(record.checkedInAtUtc) + " → " + fmt(record.checkedOutAtUtc) : "Chưa ghi nhận";
const personName = (person) => [person.saintName, person.fullName].filter(Boolean).join(" ");
const permission = {
  create: "BUOI_DIEM_DANH:CREATE", update: "BUOI_DIEM_DANH:UPDATE",
  correct: "BUOI_DIEM_DANH:CORRECT", transfer: "GHI_DANH:TRANSFER",
  assignView: "PHAN_CONG_GIAO_LY_VIEN:VIEW", assignCreate: "PHAN_CONG_GIAO_LY_VIEN:CREATE",
  assignUpdate: "PHAN_CONG_GIAO_LY_VIEN:UPDATE",
};

function useQuery(path, revision = 0, load = api) {
  const [state, setState] = useState({ data: null, error: "" });
  useEffect(() => {
    let current = true;
    setState((previous) => previous.path === path ? { ...previous, error: "" } : { path, data: null, error: "" });
    if (path) load(path).then(
      (data) => { if (current) setState({ path, data, error: "" }); },
      (error) => { if (current) setState({ path, data: null, error: error.message }); },
    );
    return () => { current = false; };
  }, [path, revision, load]);
  return state.path === path ? state : { data: null, error: "" };
}

function Field({ label, children }) {
  const id = useId();
  return <div className="ops-field"><label htmlFor={id}>{label}</label>{React.cloneElement(children, { id })}</div>;
}

function Options({ rows = [], placeholder = "Chọn", name = "name" }) {
  return <><option value="">{placeholder}</option>{rows.map((row) =>
    <option key={row.id} value={row.id}>{typeof name === "function" ? name(row) : row[name]}</option>
  )}</>;
}

function DayTime({ name, label, fallback }) {
  return <Field label={label}><input name={name} type="time" defaultValue={fallback?.slice(0, 5)} required /></Field>;
}

function DateField({ name, label, fallback, required = true }) {
  return <Field label={label}><input name={name} type="date" defaultValue={fallback || ""} required={required} /></Field>;
}

function ActionForm({ children, submit, label }) {
  const [busy, setBusy] = useState(false);
  return <form className="ops-form" onSubmit={async (event) => {
    event.preventDefault();
    setBusy(true);
    try { await submit(Object.fromEntries(new FormData(event.currentTarget))); }
    finally { setBusy(false); }
  }}>{children}<button disabled={busy} type="submit">{label}</button></form>;
}

function PeopleFlags({ value }) {
  return <>
    <label><input type="checkbox" name="studentAttendanceEnabled" defaultChecked={value?.studentAttendanceEnabled ?? true} /> Thiếu nhi</label>
    <label><input type="checkbox" name="catechistAttendanceEnabled" defaultChecked={value?.catechistAttendanceEnabled ?? true} /> Giáo lý viên</label>
  </>;
}

const flags = (values) => ({
  studentAttendanceEnabled: !!values.studentAttendanceEnabled,
  catechistAttendanceEnabled: !!values.catechistAttendanceEnabled,
});
const slots = (values) => ({ opensAt: values.opensAt + ":00", closesAt: values.closesAt + ":00", ...flags(values) });
const weekdays = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

function SchedulePanel({ schedules, scope, can, mutate, date }) {
  const [editing, setEditing] = useState(null);
  const [exception, setException] = useState(null);
  const [cancelled, setCancelled] = useState(false);
  return <section className="ops-card">
    <h2>Lịch tuần</h2>
    {schedules.error && <p role="alert">{schedules.error}</p>}
    {(schedules.data?.items || []).map((slot) => <div className="ops-row" key={slot.id}>
      <div><strong>{weekdays[slot.dayOfWeek]} · {slot.opensAt?.slice(0, 5)}–{slot.closesAt?.slice(0, 5)}</strong>
        <small>{slot.fromDate}{slot.untilDate ? " đến trước " + slot.untilDate : ""}</small>
        {slot.exceptions?.map((item) => <small key={item.date}>{item.date} · {item.cancelled ? "Hủy" : "Đổi giờ"}</small>)}
      </div>
      {can("update") && <div className="ops-actions">
        <button type="button" onClick={() => { setEditing(slot); setException(null); }}>Sửa lịch</button>
        <button type="button" onClick={() => { setException(slot); setEditing(null); setCancelled(false); }}>Ngoại lệ</button>
      </div>}
    </div>)}
    {exception && <ActionForm key={exception.id} label="Lưu ngoại lệ" submit={async (values) => {
      if (await mutate("/schedules/" + exception.id + "/exceptions/" + values.date, "PUT",
        { cancelled, ...(!cancelled ? slots(values) : {}) })) setException(null);
    }}>
      <DateField label="Ngày ngoại lệ" name="date" fallback={date} />
      <label><input type="checkbox" checked={cancelled} onChange={(event) => setCancelled(event.target.checked)} /> Hủy buổi ngày này</label>
      {!cancelled && <>
        <DayTime name="opensAt" label="Giờ mở" fallback={exception.opensAt} />
        <DayTime name="closesAt" label="Giờ đóng" fallback={exception.closesAt} />
        <PeopleFlags value={exception} />
      </>}
      <button type="button" onClick={() => setException(null)}>Đóng</button>
    </ActionForm>}
    {!exception && (editing || can("create")) && <ActionForm key={editing?.id || "new"} label={editing ? "Lưu lịch tuần" : "Thêm lịch tuần"} submit={async (values) => {
      const payload = {
        ...scope, ...slots(values), dayOfWeek: Number(values.dayOfWeek),
        fromDate: values.fromDate, untilDate: values.untilDate || null,
        ...(editing ? { version: editing.version } : {}),
      };
      if (await mutate(editing ? "/schedules/" + editing.id : "/schedules", editing ? "PUT" : "POST", payload)) setEditing(null);
    }}>
      <Field label="Thứ"><select name="dayOfWeek" defaultValue={editing?.dayOfWeek ?? new Date(date + "T12:00:00").getDay()}>
        {weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}
      </select></Field>
      <DateField label="Từ ngày" name="fromDate" fallback={editing?.fromDate || date} />
      <DateField label="Đến trước ngày" name="untilDate" fallback={editing?.untilDate} required={false} />
      <DayTime name="opensAt" label="Giờ mở" fallback={editing?.opensAt} />
      <DayTime name="closesAt" label="Giờ đóng" fallback={editing?.closesAt} />
      <PeopleFlags value={editing} />
      {editing && <button type="button" onClick={() => setEditing(null)}>Đóng</button>}
    </ActionForm>}
    {can("create") && <ActionForm label="Sinh buổi theo lịch" submit={(values) => mutate("/sessions/generate", "POST", { ...scope, ...values })}>
      <DateField name="fromDate" label="Sinh từ ngày" fallback={date} />
      <DateField name="untilDate" label="Đến hết ngày" fallback={date} />
    </ActionForm>}
  </section>;
}

function PeoplePanel({ catalog, assignments, scope, can, mutate, date, setDate }) {
  const [editing, setEditing] = useState(null);
  return <section className="ops-card">
    <h2>Phân công và chuyển lớp</h2>
    {assignments.error && <p role="alert">{assignments.error}</p>}
    {(assignments.data?.items || []).map((item) => <div className="ops-row" key={item.id}>
      <div>
        <strong>{item.fullName || catalog?.catechists?.find((person) => person.id === item.catechistId)?.fullName || item.catechistId}</strong>
        <small>{item.fromDate}{item.untilDate ? " đến trước " + item.untilDate : ""}</small>
      </div>
      {can("assignUpdate") && <button onClick={() => setEditing(item)}>Sửa thời hạn</button>}
    </div>)}
    {(editing || can("assignCreate")) && <ActionForm key={editing?.id || "new"} label={editing ? "Lưu phân công" : "Phân công giáo lý viên"} submit={async (values) => {
      const body = { ...scope, ...values, catechistId: editing?.catechistId || values.catechistId, untilDate: values.untilDate || null };
      if (await mutate(editing ? "/assignments/" + editing.id : "/assignments", editing ? "PUT" : "POST", body)) setEditing(null);
    }}>
      {!editing && <Field label="Giáo lý viên"><select name="catechistId" required><Options rows={catalog?.catechists} name={personName} /></select></Field>}
      <DateField label="Từ ngày" name="fromDate" fallback={editing?.fromDate || date} />
      <DateField label="Đến trước ngày" name="untilDate" fallback={editing?.untilDate} required={false} />
      {editing && <button type="button" onClick={() => setEditing(null)}>Đóng</button>}
    </ActionForm>}
    {can("transfer") && <ActionForm label="Xác nhận chuyển lớp" submit={(values) =>
      mutate("/transfers", "POST", { yearId: scope.yearId, sourceClassId: scope.classId, ...values })}>
      <Field label="Ngày hiệu lực"><input name="effectiveDate" type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></Field>
      <Field label="Thiếu nhi"><select name="studentId" required><Options rows={catalog?.students} name={personName} /></select></Field>
      <Field label="Lớp đích"><select name="targetClassId" required><Options rows={catalog?.classes?.filter((item) => item.id !== scope.classId)} /></select></Field>
    </ActionForm>}
  </section>;
}

function AttendancePanel({ scope, date, revision, can, mutate, user, onChanged }) {
  const [fromDate, setFrom] = useState(date);
  const [untilDate, setUntil] = useState(date);
  const [id, setId] = useState("");
  const [present, setPresent] = useState(false);
  const [editing, setEditing] = useState(null);
  const sessions = useQuery(fromDate && untilDate ? "/sessions?" + asQuery({ ...scope, fromDate, untilDate }) : null, revision);
  const roster = useQuery(id ? "/sessions/" + id + "/roster" : null, revision);
  const audit = useQuery(id && can("correct") ? "/sessions/" + id + "/corrections" : null, revision);
  return <section className="ops-card">
    <h2>Buổi và điểm danh</h2>
    <div className="ops-form">
      <Field label="Từ ngày"><input type="date" value={fromDate} onChange={(event) => { setFrom(event.target.value); setId(""); setEditing(null); }} /></Field>
      <Field label="Đến hết ngày"><input type="date" value={untilDate} onChange={(event) => { setUntil(event.target.value); setId(""); setEditing(null); }} /></Field>
      <Field label="Buổi"><select value={id} onChange={(event) => { setId(event.target.value); setEditing(null); }}>
        <Options rows={sessions.data?.items} name={(item) => fmt(item.opensAtUtc) + " · " + (item.cancelled ? "Đã hủy" : item.className)} />
      </select></Field>
    </div>
    {roster.data?.session && <CheckInOpsScan api={api} user={user} yearId={scope.yearId} classId={scope.classId} session={roster.data.session} revision={revision} onChanged={onChanged} />}
    {(sessions.error || roster.error) && <p role="alert">{sessions.error || roster.error}</p>}
    {[[roster.data?.students, "Thiếu nhi"], [roster.data?.catechists, "Giáo lý viên"]].map(([rows, label]) => rows && <div key={label}>
      <h3>{label}</h3>
      {rows.length === 0 && <p>Danh sách trống.</p>}
      {rows.map((row) => {
        const resource = row.personType === "Student" ? "THIEUNHI" : "GIAO_LY_VIEN";
        return <div className="ops-row" key={row.personId}>
          {user.permissions?.includes(resource + ":VIEW") && <CheckInOpsAvatar
            api={api} sessionId={id} person={row} canEdit={user.permissions.includes(resource + ":UPDATE")} />}
          <div><strong>{personName(row)}</strong>
            <small>{row.record?.present ? "Có mặt" : "Vắng"} · {fmt(row.record?.checkedInAtUtc)} → {fmt(row.record?.checkedOutAtUtc)}</small></div>
          {can("correct") && <button onClick={() => { setPresent(!!row.record?.present); setEditing(row); }}>Chỉnh điểm danh</button>}
        </div>;
      })}
    </div>)}
    {editing && <ActionForm key={editing.personType + editing.personId + (editing.record?.version || "")} label="Lưu chỉnh sửa" submit={async (values) => {
      const done = await mutate("/sessions/" + id + "/corrections/" + editing.personType + "/" + editing.personId, "PUT", {
        present, checkedInAtUtc: present ? utcFromVietnamInput(values.checkedInAtUtc, editing.record?.checkedInAtUtc) : null,
        checkedOutAtUtc: present ? utcFromVietnamInput(values.checkedOutAtUtc, editing.record?.checkedOutAtUtc) : null, reason: values.reason.trim(),
        expectedVersion: editing.record?.version || null,
      });
      if (done) setEditing(null);
    }}>
      <p>{personName(editing)}</p>
      <label><input name="present" type="checkbox" checked={present} onChange={(event) => setPresent(event.target.checked)} /> Có mặt</label>
      <Field label="Giờ vào"><input type="datetime-local" name="checkedInAtUtc" disabled={!present} required={present} defaultValue={vietnamInput(editing.record?.checkedInAtUtc)} /></Field>
      <Field label="Giờ ra"><input type="datetime-local" name="checkedOutAtUtc" disabled={!present} defaultValue={vietnamInput(editing.record?.checkedOutAtUtc)} /></Field>
      <Field label="Lý do"><input name="reason" required maxLength={500} /></Field>
      <button type="button" onClick={() => setEditing(null)}>Đóng</button>
    </ActionForm>}
    {id && can("correct") && <div><h3>Nhật ký chỉnh sửa</h3>
      {audit.error && <p role="alert">{audit.error}</p>}
      {(audit.data?.items || []).map((item) => <div key={item.id} className="ops-row"><div>
        <strong>{item.reason}</strong><small>{fmt(item.createdAtUtc)} · {item.actorId}</small>
        <small>Trước: {auditState(item.before)}</small><small>Sau: {auditState(item.after)}</small>
      </div></div>)}
    </div>}
  </section>;
}

export default function CheckInOps() {
  const [user, setUser] = useState(undefined);
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [date, setDate] = useState(today);
  const [section, setSection] = useState("overview");
  const [yearId, setYearId] = useState("");
  const [classId, setClassId] = useState("");
  const scope = { yearId, classId };
  const can = (key) => user?.permissions?.includes(permission[key]);
  const layout = useQuery(user && section === "overview" ? "/api/Dashboard/layout" : null, revision);
  const branding = useQuery("/branding", revision);
  const catalog = useQuery(user ? asQuery({ ...scope, onDate: date }) : null, revision, loadCatalog);
  const [lastCatalog, setLastCatalog] = useState(null);
  const schedules = useQuery(user && classId ? "/schedules?" + asQuery(scope) : null, revision);
  const assignments = useQuery(user && classId && can("assignView") ? "/assignments?" + asQuery(scope) : null, revision);
  useEffect(() => {
    api("/auth/me").then(setUser, (error) => {
      setUser(null);
      if (error.status !== 401) setNotice(error.message);
    });
  }, []);
  useEffect(() => {
    if (catalog.data) setLastCatalog(catalog.data);
    else if (!user) setLastCatalog(null);
  }, [catalog.data, user]);
  async function mutate(path, method, body) {
    try {
      await api(path, { method, body });
      setRevision((value) => value + 1);
      setNotice("Đã lưu.");
      return true;
    } catch (error) {
      if (error.status === 401) setUser(null);
      if (error.status === 409) setRevision((value) => value + 1);
      setNotice(error.message + (error.status === 409 ? " Kiểm tra dữ liệu vừa tải lại trước khi thử lại." : ""));
      return false;
    }
  }
  const data = catalog.data ?? (lastCatalog && { years: lastCatalog.years, classes: lastCatalog.classes });
  const reportYear = data?.years?.find((year) => year.id === yearId);
  return <main className="checkin-ops">
    <header><div className="ops-brand">{branding.data?.logoUrl && <img src={branding.data.logoUrl} alt="" width="40" height="40" />}<h1>{branding.data?.name || "Vận hành điểm danh"}</h1></div>
      {user && <div className="ops-actions"><span>{user.fullName || user.email}</span>
        <button onClick={async () => { if (await mutate("/auth/logout", "POST")) { setUser(null); setYearId(""); setClassId(""); setNotice(""); } }}>Đăng xuất</button>
      </div>}
    </header>
    {notice && <p className="ops-notice" role="status">{notice}</p>}
    {user === undefined && <p>Đang kiểm tra phiên…</p>}
    {user === null && <section className="ops-card"><h2>Đăng nhập quản trị</h2>
      <ActionForm label="Đăng nhập" submit={async (body) => {
        try { await api("/auth/login", { method: "POST", body }); setUser(await api("/auth/me")); setNotice(""); }
        catch (error) { setNotice(error.message); }
      }}>
        <Field label="Email"><input name="email" type="email" autoComplete="username" required /></Field>
        <Field label="Mật khẩu"><input name="password" type="password" autoComplete="current-password" required /></Field>
      </ActionForm>
    </section>}
    {user && <>
      <nav className="ops-nav" aria-label="Chức năng CheckInApp">
        {[["overview", "Tổng quan"], ["attendance", "Điểm danh"], ["catalog", "Danh mục và Excel"], ["reports", "Báo cáo"], ["admin", "Tài khoản"]].map(([key, label]) =>
          <button key={key} type="button" aria-pressed={section === key} onClick={() => setSection(key)}>{label}</button>)}
      </nav>
      <div className="ops-card ops-form">
        <Field label="Năm học"><select value={yearId} onChange={(event) => { setYearId(event.target.value); setClassId(""); }}>
          <Options rows={data?.years} /></select></Field>
        <Field label="Lớp"><select value={classId} disabled={!yearId} onChange={(event) => setClassId(event.target.value)}>
          <Options rows={data?.classes?.filter((item) => item.yearId === yearId)} /></select></Field>
      </div>
      {catalog.error && <p role="alert">{catalog.error}</p>}
      {section === "overview" && <CheckInOpsOverview api={api} layout={layout.data} catalog={data} selectedClass={data?.classes?.find((item) => item.id === classId)} openSection={setSection} onChanged={() => setRevision((value) => value + 1)} />}
      {section === "admin" && <CheckInOpsAdmin api={api} user={user} onChanged={() => setRevision((value) => value + 1)} />}
      {section === "catalog" && <CheckInOpsCatalog api={api} user={user} yearId={yearId} classId={classId} onChanged={() => setRevision((value) => value + 1)} />}
      {section === "reports" && reportYear && user.permissions?.includes("BUOI_DIEM_DANH:REPORT") &&
        <CheckInReports key={yearId + ":" + classId} api={api} year={reportYear} classId={classId} revision={revision} />}
      {section === "attendance" && classId && <div className="ops-grid" key={classId}>
        <SchedulePanel schedules={schedules} scope={scope} can={can} mutate={mutate} date={date} />
        <PeoplePanel catalog={data} assignments={assignments} scope={scope} can={can} mutate={mutate} date={date} setDate={setDate} />
        <AttendancePanel scope={scope} date={date} revision={revision} can={can} mutate={mutate} user={user} onChanged={() => setRevision((value) => value + 1)} />
      </div>}
    </>}
  </main>;
}
