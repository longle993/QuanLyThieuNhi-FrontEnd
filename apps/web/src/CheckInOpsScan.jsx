import React, { useEffect, useId, useRef, useState } from "react";
import { cardPath, canScan, hasGrant, newScan, scanGroups, shouldRetryScan } from "./checkinOpsScan.js";
import "./checkinOpsScan.css";

const printLimit = 20;
const personName = (person) => [person.saintName, person.fullName].filter(Boolean).join(" ");

function ScanForm({ api, user, session, onChanged }) {
  const [type, setType] = useState(() => scanGroups.find((group) => canScan(user, group) && session[group.enabled])?.type ?? "Student");
  const [code, setCode] = useState("");
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  const video = useRef(null);
  const running = useRef(false);
  const activeCamera = useRef(null);
  const inputId = useId();
  const groupId = useId();
  const group = scanGroups.find((item) => item.type === type);
  const mayScan = session.status === "Open" && !session.cancelled && session[group.enabled] && canScan(user, group);

  function closeCamera() {
    const active = activeCamera.current;
    activeCamera.current = null;
    active?.controls?.stop();
    setCamera(false);
  }

  useEffect(() => () => {
    const active = activeCamera.current;
    activeCamera.current = null;
    active?.controls?.stop();
  }, []);

  useEffect(() => {
    if (!mayScan) closeCamera();
  }, [mayScan]);

  async function submit(attempt, value, method) {
    if (running.current) return;
    let scan;
    try {
      scan = attempt ?? newScan(session.id, group, value, method);
    } catch (reason) {
      setError(reason.message);
      return;
    }
    running.current = true;
    closeCamera();
    setBusy(true);
    setPending(null);
    setResult(null);
    setError("");
    try {
      const response = await api(scan.path, { method: "POST", body: scan.body });
      setResult(response);
      setCode("");
      onChanged?.(response);
    } catch (reason) {
      setError(reason.message);
      if (shouldRetryScan(reason)) setPending(scan);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function startCamera() {
    closeCamera();
    setCamera(true);
    setError("");
    setResult(null);
    const active = {};
    activeCamera.current = active;
    void (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const { BarcodeFormat } = await import("@zxing/library");
        if (activeCamera.current !== active || !video.current) return;
        const controls = await new BrowserMultiFormatReader().decodeFromVideoDevice(undefined, video.current, (scan) => {
          if (scan && activeCamera.current === active)
            void submit(null, scan.getText(), scan.getBarcodeFormat() === BarcodeFormat.QR_CODE ? "QR" : "Barcode");
        });
        if (activeCamera.current === active) active.controls = controls;
        else controls.stop();
      } catch {
        if (activeCamera.current !== active) return;
        closeCamera();
        setError("Không mở được camera. Kiểm tra quyền camera hoặc nhập mã thẻ.");
      }
    })();
  }

  return <div>
    <h3>Quét thẻ điểm danh</h3>
    <label htmlFor={groupId}>Nhóm điểm danh</label>{" "}
    <select id={groupId} value={type} disabled={busy} onChange={(event) => {
      setType(event.target.value); closeCamera(); setPending(null); setResult(null); setError("");
    }}>
      {scanGroups.filter((item) => canScan(user, item)).map((item) => <option key={item.type} value={item.type}>{item.label}</option>)}
    </select>
    {!mayScan && <p>Chọn buổi đang mở và đã bật điểm danh cho nhóm này.</p>}
    <div className="ops-actions">
      {camera
        ? <button type="button" onClick={closeCamera}>Tắt camera</button>
        : <button type="button" disabled={!mayScan || busy || !!pending} onClick={startCamera}>Bật camera</button>}
    </div>
    <video className="ops-scan-video" ref={video} hidden={!camera} muted playsInline />
    <form className="ops-form" onSubmit={(event) => { event.preventDefault(); void submit(null, code, "Barcode"); }}>
      <div className="ops-field">
        <label htmlFor={inputId}>Mã thẻ hoặc đầu đọc USB</label>
        <input id={inputId} value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" maxLength={512}
          disabled={!mayScan || busy || !!pending} required />
      </div>
      <button disabled={!mayScan || busy || !!pending || !code.trim()}>Ghi nhận điểm danh</button>
    </form>
    {busy && <p role="status">Đang ghi nhận…</p>}
    {result && <p role="status"><strong>{result.studentName}</strong>{" · "}{
      result.resultCode === "AlreadyCheckedIn" ? (result.present ? "Đã điểm danh trước đó" : "Đã ghi nhận vắng")
        : "Đã điểm danh"
    }</p>}
    {error && <p role="alert">{error}</p>}
    {pending && <div className="ops-actions">
      <button type="button" disabled={busy} onClick={() => void submit(pending)}>Thử lại lượt quét</button>
      <button type="button" onClick={() => { setPending(null); setError(""); }}>Bỏ lượt quét</button>
    </div>}
  </div>;
}

function printCards(cards, className) {
  const page = window.open("", "_blank", "width=800,height=640");
  if (!page) throw new Error("Trình duyệt chặn cửa sổ in.");
  page.opener = null;
  const printDoc = page.document;
  printDoc.title = "Thẻ điểm danh";
  const style = printDoc.createElement("style");
  style.textContent = "@page{size:A4;margin:10mm}body{font:14px system-ui;margin:0}.cards{display:flex;gap:5mm;flex-wrap:wrap}.card{box-sizing:border-box;width:86mm;height:50mm;border:1px solid #333;border-radius:3mm;display:flex;gap:4mm;align-items:center;padding:5mm;break-inside:avoid}.name{font-size:16px;font-weight:700}.details{flex:1}.card img{width:30mm;height:30mm}";
  printDoc.head.append(style);
  const container = printDoc.createElement("main");
  container.className = "cards";
  printDoc.body.append(container);
  const images = cards.map(({ blob }) => URL.createObjectURL(blob));
  page.addEventListener("pagehide", () => images.forEach((image) => URL.revokeObjectURL(image)), { once: true });
  const loading = cards.map(({ person, group }, index) => {
    const card = printDoc.createElement("article");
    card.className = "card";
    const details = printDoc.createElement("div");
    details.className = "details";
    for (const [index, value] of [group.label, personName(person), className].entries()) {
      const line = printDoc.createElement("div");
      if (index === 1) line.className = "name";
      line.textContent = value;
      details.append(line);
    }
    const image = printDoc.createElement("img");
    image.alt = "Mã QR điểm danh";
    image.src = images[index];
    card.append(details, image);
    container.append(card);
    return image.decode();
  });
  void Promise.all(loading).then(() => {
    if (!page.closed) { page.focus(); page.print(); }
  }, () => {
    if (!page.closed) {
      const error = printDoc.createElement("p");
      error.textContent = "Không tải được mã QR. Kiểm tra phiên đăng nhập và thử in lại.";
      printDoc.body.replaceChildren(error);
    }
  });
}

function PrintCards({ api, user, session, revision }) {
  const [type, setType] = useState(() => scanGroups.find((group) => hasGrant(user, group.functionId, "VIEW"))?.type ?? "Student");
  const [roster, setRoster] = useState(null);
  const [selected, setSelected] = useState([]);
  const [available, setAvailable] = useState([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const groupId = useId();
  const group = scanGroups.find((item) => item.type === type);
  const rows = roster?.[group.route] ?? [];
  const canIssue = hasGrant(user, group.functionId, "UPDATE");

  useEffect(() => {
    let current = true;
    api("/sessions/" + session.id + "/roster").then(
      (value) => { if (current) setRoster(value); },
      (reason) => { if (current) setError(reason.message); },
    );
    return () => { current = false; };
  }, [api, session.id, revision]);

  async function prepare(issue) {
    const people = rows.filter((row) => selected.includes(row.personId));
    setBusy(true);
    setError("");
    setStatus("");
    setAvailable([]);
    const prepared = [];
    const failures = [];
    for (const person of people) {
      const path = cardPath(session.id, group, person.personId);
      try {
        if (issue) await api(path, { method: "POST" });
        const blob = await api(path, { blob: true });
        prepared.push({ person, group, blob });
      } catch (reason) {
        failures.push(personName(person) + " · " + reason.message);
      }
    }
    setAvailable(prepared);
    if (prepared.length) setStatus("Đã chuẩn bị " + prepared.length + " thẻ.");
    if (failures.length) setError(failures.join(" "));
    setBusy(false);
  }

  return <div>
    <h3>In thẻ QR</h3>
    <label htmlFor={groupId}>Nhóm in thẻ</label>{" "}
    <select id={groupId} value={type} disabled={busy} onChange={(event) => {
      setType(event.target.value); setSelected([]); setAvailable([]); setStatus(""); setError("");
    }}>
      {scanGroups.filter((item) => hasGrant(user, item.functionId, "VIEW")).map((item) => <option key={item.type} value={item.type}>{item.label}</option>)}
    </select>
    <p>Chọn tối đa {printLimit} người từ danh sách của buổi.</p>
    {roster && rows.length === 0 && <p>Danh sách trống.</p>}
    <div className="ops-scan-people">{rows.map((person) => <label key={person.personId}>
      <input type="checkbox" checked={selected.includes(person.personId)}
        disabled={busy || (!selected.includes(person.personId) && selected.length >= printLimit)}
        onChange={(event) => {
          setSelected((items) => event.target.checked ? [...items, person.personId] : items.filter((id) => id !== person.personId));
          setAvailable([]); setStatus(""); setError("");
        }} />{" "}{personName(person)}
    </label>)}</div>
    <div className="ops-actions">
      <button type="button" disabled={!selected.length || busy} onClick={() => void prepare(false)}>Chuẩn bị thẻ đã cấp</button>
      {canIssue && <button type="button" disabled={!selected.length || busy} onClick={() => void prepare(true)}>Cấp mã còn thiếu và chuẩn bị</button>}
      {available.length > 0 && <button type="button" onClick={() => {
        try { printCards(available, session.className); }
        catch (reason) { setError(reason.message); }
      }}>In / Lưu PDF</button>}
    </div>
    {busy && <p role="status">Đang chuẩn bị thẻ…</p>}
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export default function CheckInOpsScan({ api, user, yearId, classId, session, revision, onChanged }) {
  if (!user || !yearId || !classId || !session?.id) return null;
  const scanning = scanGroups.some((group) => canScan(user, group));
  const printing = scanGroups.some((group) => hasGrant(user, group.functionId, "VIEW"));
  if (!scanning && !printing) return null;
  return <div className="ops-scan" key={session.id}>
    {scanning && <ScanForm api={api} user={user} session={session} onChanged={onChanged} />}
    {printing && <PrintCards api={api} user={user} session={session} revision={revision} />}
  </div>;
}
