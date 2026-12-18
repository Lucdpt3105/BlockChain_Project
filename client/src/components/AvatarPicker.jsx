"use client";

import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { api } from "../utils/api";

export default function AvatarPicker({ value, onChange, onPreview }) {
  const { getAccessToken, setUser } = useAuth();
  const [images, setImages] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function browse(next) {
    setBusy(true); setError("");
    try {
      const token = await getAccessToken();
      const data = await api(`/users/me/avatars${next ? `?cursor=${encodeURIComponent(next)}` : ""}`, { token });
      setImages(previous => next ? [...(previous || []), ...data.images] : data.images);
      setCursor(data.nextCursor);
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }

  async function upload(file) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || file.size > 4 * 1024 * 1024) { setError("Chọn ảnh JPG, PNG, WebP hoặc AVIF dưới 4 MB."); return; }
    const preview = onPreview ? URL.createObjectURL(file) : null;
    if (preview) onPreview(preview);
    setBusy(true); setError("");
    try {
      const token = await getAccessToken();
      const body = new FormData();
      body.set("image", file);
      const data = await api("/users/me/avatar", { method: "POST", token, body });
      setUser(data.user);
      onChange(data.user.avatarUrl);
      setImages(null);
    } catch (cause) { setError(cause.message); }
    finally {
      if (preview) { onPreview(null); URL.revokeObjectURL(preview); }
      setBusy(false);
    }
  }

  return <div className="avatar-picker">
    <div className="avatar-picker-actions">
      {value && <img className="avatar-picker-preview" src={value} alt="Avatar hiện tại" />}
      <label className="button secondary">Tải ảnh lên<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} onChange={event => { upload(event.target.files?.[0]); event.target.value = ""; }} /></label>
      <button className="button quiet" type="button" disabled={busy} onClick={() => browse()}>Ảnh đã tải lên</button>
    </div>
    {images && <div className="avatar-library" aria-label="Thư viện avatar Cloudinary">
      {images.length ? images.map(image => <button type="button" key={image.id} className={image.url === value ? "selected" : ""} onClick={() => onChange(image.url)} aria-label="Chọn ảnh đại diện"><img src={image.url} alt="" /></button>) : <p>Bạn chưa tải avatar nào lên Cloudinary.</p>}
      {cursor && <button className="button quiet" type="button" disabled={busy} onClick={() => browse(cursor)}>Xem thêm</button>}
    </div>}
    {error && <p className="field-error" role="alert">{error}</p>}
  </div>;
}
