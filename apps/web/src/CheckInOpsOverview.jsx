import React, { useState } from "react";

const names = { summary: "Tóm tắt", selection: "Lớp đang chọn", shortcuts: "Lối tắt" };
const defaultWidgets = Object.keys(names);

export default function CheckInOpsOverview({ api, layout, catalog, selectedClass, openSection, onChanged }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const widgets = layout?.widgets || defaultWidgets;
  function move(index, target) {
    setDraft((current) => {
      const order = [...current];
      [order[index], order[target]] = [order[target], order[index]];
      return order;
    });
  }
  async function save() {
    setBusy(true);
    try {
      await api("/api/Dashboard/layout", { method: "PUT", body: { widgets: draft } });
      setDraft(null);
      setError("");
      onChanged();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  const sections = {
    summary: catalog && <p>{catalog.years?.length || 0} năm học · {catalog.classes?.length || 0} lớp trong phạm vi</p>,
    selection: <p>{selectedClass ? "Đang chọn " + selectedClass.name : "Chọn năm học và lớp để xem lịch và buổi điểm danh."}</p>,
    shortcuts: <div className="ops-actions">
      <button type="button" onClick={() => openSection("attendance")}>Mở điểm danh</button>
      <button type="button" onClick={() => openSection("catalog")}>Mở danh mục</button>
    </div>,
  };
  return <section className="ops-card">
    <h2>Tổng quan điểm danh</h2>
    {widgets.map((key) => <React.Fragment key={key}>{sections[key]}</React.Fragment>)}
    {error && <p role="alert">{error}</p>}
    {draft ? <div>
      {draft.map((key, index) => <div className="ops-row" key={key}>
        <span>{names[key]}</span>
        <div className="ops-actions">
          <button type="button" aria-label={"Đưa " + names[key] + " lên"} disabled={index === 0} onClick={() => move(index, index - 1)}>↑</button>
          <button type="button" aria-label={"Đưa " + names[key] + " xuống"} disabled={index === draft.length - 1} onClick={() => move(index, index + 1)}>↓</button>
          <button type="button" onClick={() => setDraft(draft.filter((item) => item !== key))}>Ẩn</button>
        </div>
      </div>)}
      {defaultWidgets.filter((key) => !draft.includes(key)).map((key) =>
        <button type="button" key={key} onClick={() => setDraft([...draft, key])}>Hiện {names[key]}</button>)}
      <div className="ops-actions">
        <button disabled={busy || !draft.length} type="button" onClick={save}>Lưu tổng quan</button>
        <button disabled={busy} type="button" onClick={() => { setDraft(null); setError(""); }}>Hủy</button>
      </div>
    </div> : <button type="button" onClick={() => setDraft([...widgets])}>Tùy chỉnh tổng quan</button>}
  </section>;
}
