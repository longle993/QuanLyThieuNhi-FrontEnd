import React, { useEffect, useId, useState } from "react";

const initialsFor = (name) => name.trim().split(/\s+/).slice(-2).map((part) => part[0]?.toUpperCase()).join("");
const fileLimit = 5_000_000;

async function resizedPng(file) {
  if (!["image/png", "image/jpeg"].includes(file.type) || file.size > fileLimit)
    throw new Error("Chọn ảnh JPEG hoặc PNG tối đa 5 MB.");
  const image = await createImageBitmap(file);
  try {
    const size = Math.min(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(size, 512);
    const left = (image.width - size) / 2;
    const top = (image.height - size) / 2;
    canvas.getContext("2d").drawImage(image, left, top, size, size, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("Không tạo được ảnh PNG.")), "image/png",
    ));
  } finally {
    image.close();
  }
}

export default function CheckInOpsAvatar({ api, sessionId, person, canEdit = false }) {
  const id = person.personId ?? person.id;
  const type = person.personType;
  const name = [person.saintName, person.fullName].filter(Boolean).join(" ");
  const segment = encodeURIComponent(type) + "/" + encodeURIComponent(id) + "/avatar";
  const path = sessionId
    ? "/sessions/" + encodeURIComponent(sessionId) + "/people/" + segment
    : "/catalog-admin/people/" + segment;
  const uploadId = useId();
  const [source, setSource] = useState(null);
  const [hasAvatar, setHasAvatar] = useState(false);
  const [revision, refresh] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let image;
    setSource(null);
    setHasAvatar(false);
    setError("");
    api(path, { blob: true }).then((blob) => {
      if (active && blob) {
        image = URL.createObjectURL(blob);
        setSource(image);
        setHasAvatar(true);
      }
    }).catch((reason) => {
      if (active && reason.status !== 404) setError(reason.message);
    });
    return () => {
      active = false;
      if (image) URL.revokeObjectURL(image);
    };
  }, [api, path, revision]);

  async function replace(file) {
    setBusy(true);
    setError("");
    try {
      const data = new FormData();
      data.append("file", await resizedPng(file), "avatar.png");
      await api(path, { method: "PUT", body: data });
      refresh((value) => value + 1);
    } catch (reason) {
      setError(reason.message || "Không thể lưu ảnh.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await api(path, { method: "DELETE" });
      refresh((value) => value + 1);
    } catch (reason) {
      setError(reason.message || "Không thể xóa ảnh.");
    } finally {
      setBusy(false);
    }
  }

  return <div>
    {source
      ? <img alt={"Ảnh hồ sơ " + name} src={source} width={44} height={44} style={{ borderRadius: "50%", objectFit: "cover" }} />
      : <span aria-label={"Hồ sơ " + name} style={{
        width: 44, height: 44, borderRadius: "50%", display: "inline-grid", placeItems: "center", background: "#eef5f9",
      }}>{initialsFor(name) || "—"}</span>}
    {canEdit && <details>
      <summary>Cập nhật ảnh</summary>
      <label htmlFor={uploadId}>Chọn ảnh JPEG hoặc PNG</label>{" "}
      <input id={uploadId} type="file" accept="image/jpeg,image/png" disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void replace(file);
        }} />
      {hasAvatar && <button type="button" disabled={busy} onClick={() => void remove()}>Xóa ảnh</button>}
    </details>}
    {busy && <small role="status">Đang cập nhật ảnh…</small>}
    {error && <small role="alert">{error}</small>}
  </div>;
}
