import React, { useEffect, useState } from "react";
import CheckInOpsBranding from "./CheckInOpsBranding.jsx";

function AdminForm({ children, action, label }) {
  const [submitting, setSubmitting] = useState(false);
  return <form className="ops-form" onSubmit={async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setSubmitting(true);
    try {
      if (await action(values)) form.reset();
    } finally {
      setSubmitting(false);
    }
  }}>
    {children}<button type="submit" disabled={submitting}>{label}</button>
  </form>;
}

export default function CheckInOpsAdmin({ api, user, onChanged }) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [directory, setDirectory] = useState(null);
  const [roleData, setRoleData] = useState(null);
  const [revision, setRevision] = useState(0);
  const [roleId, setRoleId] = useState("");
  const [role, setRole] = useState(null);

  useEffect(() => {
    let active = true;
    setDirectory(null);
    setRoleData(null);
    if (!user?.id) return undefined;
    (async () => {
      try {
        await api("/admin/access");
        const [accounts, roles] = await Promise.all([api("/admin/accounts"), api("/admin/roles")]);
        if (active) {
          setDirectory(accounts);
          setRoleData(roles);
        }
      } catch (failure) {
        if (active && failure.status !== 403 && failure.status !== 401) setError(failure.message);
      }
    })();
    return () => { active = false; };
  }, [api, user?.id, revision]);

  async function save(path, method, body) {
    setStatus("");
    setError("");
    try {
      await api(path, { method, body });
      setStatus("Đã lưu.");
      if (path.startsWith("/admin/")) setRevision((value) => value + 1);
      onChanged?.();
      return true;
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409 && path.startsWith("/admin/")) {
        setRevision((value) => value + 1);
        if (path.startsWith("/admin/roles/")) {
          setRoleId("");
          setRole(null);
        }
      }
      return false;
    }
  }

  const assignable = roleData?.items.filter((item) => item.isActive && item.name !== "Admin") ?? [];
  const newRole = () => ({ name: "", description: "", isActive: true, grants: [] });
  function selectRole(id) {
    setRoleId(id);
    setRole(id ? roleData.items.find((item) => item.id === id) : newRole());
  }

  return <>
    <section className="ops-card">
      <h2>Đổi mật khẩu</h2>
      <AdminForm label="Lưu mật khẩu" action={(data) => save("/auth/change-password", "POST", Object.fromEntries(data))}>
        <label>Mật khẩu hiện tại <input name="currentPassword" type="password" autoComplete="current-password" required /></label>
        <label>Mật khẩu mới <input name="newPassword" type="password" autoComplete="new-password" required /></label>
        <label>Xác nhận mật khẩu <input name="confirmPassword" type="password" autoComplete="new-password" required /></label>
      </AdminForm>
    </section>

    {directory && roleData && <div className="ops-grid">
      <section className="ops-card">
        <h2>Tài khoản</h2>
        <AdminForm label="Tạo tài khoản" action={(data) => save("/admin/accounts", "POST", {
          userName: data.get("userName"), email: data.get("email"),
          password: data.get("password"), roleId: data.get("roleId") || null,
        })}>
          <label>Tên đăng nhập <input name="userName" autoComplete="off" maxLength={256} required /></label>
          <label>Email <input name="email" type="email" autoComplete="off" maxLength={254} required /></label>
          <label>Mật khẩu khởi tạo <input name="password" type="password" autoComplete="new-password" required /></label>
          <label>Vai trò <select name="roleId"><option value="">Chưa gán</option>
            {assignable.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
        </AdminForm>

        {directory.items.map((account) => {
          const protectedAccount = account.id === user.id || account.roles.some((item) => item.name === "Admin");
          return <details key={account.id}>
            <summary>{account.userName} · {account.enabled ? "Đã kích hoạt" : "Chưa kích hoạt"}</summary>
            <p>{account.email || "Chưa có email"} · {account.roles.map((item) => item.name).join(", ") || "Chưa có vai trò"}</p>
            {!protectedAccount && <AdminForm key={"profile-" + account.version} label="Lưu thông tin" action={(data) =>
              save("/admin/accounts/" + account.id + "/profile", "PUT", { ...Object.fromEntries(data), version: account.version })}>
              <label>Tên đăng nhập <input name="userName" defaultValue={account.userName} maxLength={256} required /></label>
              <label>Email <input name="email" type="email" defaultValue={account.email || ""} maxLength={254} required /></label>
              <label>Điện thoại <input name="phoneNumber" type="tel" defaultValue={account.phoneNumber || ""} maxLength={20} /></label>
              <small>Đổi email yêu cầu kích hoạt lại tài khoản.</small>
            </AdminForm>}
            {(!protectedAccount || !account.enabled) && <AdminForm
              label={account.enabled ? "Tắt kích hoạt" : "Kích hoạt"}
              action={() => save("/admin/accounts/" + account.id + "/activation", "POST", { enabled: !account.enabled })}
            />}
            {!protectedAccount && <AdminForm label="Gán vai trò" action={(data) =>
              save("/admin/accounts/" + account.id + "/role", "PUT", { roleId: data.get("role") })}>
              <label>Vai trò mới <select name="role" required><option value="">Chọn vai trò</option>
                {assignable.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></label>
            </AdminForm>}
            {account.giaoLyVienId ? <p>Giáo lý viên liên kết: {directory.catechists.find((item) => item.id === account.giaoLyVienId)?.name ?? account.giaoLyVienId}</p>
              : <AdminForm label="Liên kết giáo lý viên" action={(data) =>
                save("/admin/accounts/" + account.id + "/catechist", "PUT", { catechistId: data.get("catechistId") })}>
                <label>Giáo lý viên <select name="catechistId" required><option value="">Chọn giáo lý viên</option>
                  {directory.catechists.filter((item) => !directory.items.some((other) => other.giaoLyVienId === item.id))
                    .map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></label>
              </AdminForm>}
          </details>;
        })}
      </section>

      <section className="ops-card">
        <h2>Vai trò và quyền</h2>
        <label>Vai trò <select value={roleId} onChange={(event) => selectRole(event.target.value)}>
          <option value="">Vai trò mới</option>
          {roleData.items.filter((item) => item.name !== "Admin").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <button type="button" onClick={() => selectRole("")}>Tạo vai trò</button>
        {role && <AdminForm key={roleId || "new"} label="Lưu vai trò" action={async (data) => {
          const saved = await save(roleId ? "/admin/roles/" + roleId : "/admin/roles", roleId ? "PUT" : "POST", {
            name: data.get("name"), description: data.get("description"), isActive: data.has("isActive"),
            grants: data.getAll("grant"), version: role.version || null,
          });
          if (saved) { setRole(null); setRoleId(""); }
          return saved;
        }}>
          <label>Tên vai trò <input name="name" defaultValue={role.name} required maxLength={256} /></label>
          <label>Mô tả <input name="description" defaultValue={role.description || ""} maxLength={256} /></label>
          <label><input name="isActive" type="checkbox" defaultChecked={role.isActive} /> Đang hoạt động</label>
          <fieldset><legend>Quyền</legend>
            {roleData.available.map((item) => <div key={item.key}><label>
              <input name="grant" type="checkbox" value={item.key} defaultChecked={role.grants.includes(item.key)} /> {item.function} · {item.action}
            </label></div>)}
          </fieldset>
        </AdminForm>}
      </section>
    </div>}
    {directory && <CheckInOpsBranding api={api} onChanged={onChanged} />}
    {status && <p role="status">{status}</p>}
    {error && <p role="alert">{error}</p>}
  </>;
}
