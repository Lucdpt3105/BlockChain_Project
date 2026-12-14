"use client";

import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";

export default function ModerationQueue() {
  const { getAccessToken } = useAuth();
  const [items, setItems] = useState([]), [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(""), [reason, setReason] = useState("");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    try { const data = await api("/artworks/verifications/admin/queue", { token: await getAccessToken() }); setItems(data.verifications); }
    catch (cause) { setError(cause.message); }
  }, [getAccessToken]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!selected) return;
    let active = true, url = "";
    setPreview("");
    getAccessToken().then(async token => {
      const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
      const response = await fetch(`${base}/api/artworks/verifications/${selected.id}/preview`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Ảnh xem trước không còn sẵn sàng; yêu cầu người đăng kiểm tra lại ảnh.");
      url = URL.createObjectURL(await response.blob());
      if (active) setPreview(url); else URL.revokeObjectURL(url);
    }).catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [selected, getAccessToken]);
  async function decide(decision) {
    setBusy(true); setError("");
    try {
      await api(`/artworks/verifications/${selected.id}/review`, { method: "POST", token: await getAccessToken(), body: { decision, reason } });
      setSelected(null); setReason(""); await refresh();
    } catch (cause) { setError(cause.message); } finally { setBusy(false); }
  }
  async function evidence(id) {
    try {
      const token = await getAccessToken();
      const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
      const response = await fetch(`${base}/api/artworks/verifications/${selected.id}/evidence/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Không tải được bằng chứng.");
      const url = URL.createObjectURL(await response.blob()), link = document.createElement("a");
      link.href = url; link.download = `evidence-${id}`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { setError(cause.message); }
  }
  return <section className="space-y-5"><h1 className="text-2xl font-semibold">Kiểm duyệt ảnh</h1>
    <p>Đối chiếu nội dung, tác phẩm tương đồng và bằng chứng trước khi quyết định. Phê duyệt cho phép đăng cả ảnh bị model cảnh báo.</p>
    {error && <p role="alert">{error}</p>}
    <button className="button" onClick={refresh} disabled={busy}>Tải lại hàng đợi</button>
    {!items.length && <p>Không có yêu cầu đang chờ.</p>}
    <div className="flex flex-wrap gap-3">{items.map(item => <button key={item.id} className="button" disabled={busy} onClick={() => { setSelected(item); setReason(""); setError(""); }}>{item.id.slice(0, 8)} · {item.verificationResult} · {item.contentModerationStatus}</button>)}</div>
    {selected && <article className="space-y-4 rounded-xl border p-5">
      <h2>Hồ sơ {selected.id}</h2><p>{selected.moderationReason}</p>
      {preview && <img src={preview} alt="Ảnh đang chờ kiểm duyệt, có thể chứa nội dung nhạy cảm" className="max-h-96 max-w-full object-contain" />}
      <h3>Tác phẩm tương đồng</h3>{selected.matches.map(match => <p key={match.matchedArtworkId}><a href={`/artworks/${match.matchedArtworkId}`} target="_blank" rel="noreferrer">Xem {match.matchedArtworkId}</a> · {match.similarity.toFixed(1)}% bit tương đồng</p>)}
      <h3>Bằng chứng</h3>{selected.evidence.map(item => <button key={item.id} className="button" onClick={() => evidence(item.id)}>{item.evidenceType} · {item.description || "Tải tài liệu"}</button>)}
      <label className="block">Lý do quyết định<textarea className="block w-full rounded border bg-background p-3" value={reason} maxLength={1000} onChange={event => setReason(event.target.value)} /></label>
      <div className="flex gap-3"><button className="button primary" disabled={busy || !reason.trim() || !preview} onClick={() => decide("APPROVED")}>Phê duyệt</button><button className="button" disabled={busy || !reason.trim()} onClick={() => decide("REJECTED")}>Từ chối</button></div>
    </article>}
  </section>;
}
