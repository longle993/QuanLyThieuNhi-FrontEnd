import React, { useEffect, useState } from "react";

const maxBytes = 1_000_000;
const maxDimension = 1024;

export default function CheckInOpsBranding({ api, revision, onChanged }) {
  const [branding, setBranding] = useState(null);
  const [name, setName] = useState("");
  const [logo, setLogo] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api("/branding").then((data) => {
      if (active) { setBranding(data); setName(data.name); }
    }, (failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [api, revision]);

  async function choose(file) {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > maxBytes)
        throw new Error("Chọn PNG, JPEG hoặc WebP, tối đa 1 MB.");
      const bitmap = await createImageBitmap(file);
      try {
        if (bitmap.width > maxDimension || bitmap.height > maxDimension)
          throw new Error("Logo tối đa 1024 × 1024 pixel.");
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext("2d").drawImage(bitmap, 0, 0);
        const encoded = canvas.toDataURL("image/png");
        if (Math.ceil(encoded.split(",")[1].length * 3 / 4) > maxBytes)
          throw new Error("Logo PNG sau chuyển đổi vượt 1 MB.");
        setLogo(encoded);
        setRemoveLogo(false);
      } finally {
        bitmap.close();
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const updated = await api("/branding", { method: "PUT", body: {
        name: name.trim(), version: branding.version, logoBase64: logo?.split(",")[1] || null, removeLogo,
      } });
      setBranding(updated);
      setLogo(null);
      setRemoveLogo(false);
      setMessage("Đã lưu thông tin web.");
      onChanged?.();
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409) {
        const latest = await api("/branding").catch(() => null);
        if (latest) {
          setBranding(latest);
          setName(latest.name);
          setLogo(null);
          setRemoveLogo(false);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return <section className="ops-card">
    <h2>Thông tin web</h2>
    {branding && <form className="ops-form" onSubmit={submit}>
      <label>Tên web <input value={name} required maxLength={100} onChange={(event) => setName(event.target.value)} /></label>
      <label>Logo <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
        onChange={(event) => { choose(event.target.files?.[0]); event.target.value = ""; }} /></label>
      {!removeLogo && (logo || branding.logoUrl) &&
        <img src={logo || branding.logoUrl} alt="Logo xem trước" width="64" height="64" style={{ objectFit: "contain" }} />}
      {!removeLogo && (logo || branding.logoUrl) && <button type="button" onClick={() => { setLogo(null); setRemoveLogo(true); }}>Xóa logo</button>}
      <button type="submit" disabled={busy || !name.trim()}>Lưu thông tin web</button>
    </form>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
