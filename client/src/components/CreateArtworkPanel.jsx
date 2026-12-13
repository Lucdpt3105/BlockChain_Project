"use client";
import { useEffect, useRef, useState } from "react";
import { FiUploadCloud, FiX } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import { api } from "../utils/api";
import ArtworkVerificationFeedback from "./ArtworkVerificationFeedback";

export function CreateArtworkPanel({ canTransact, currentAccount, isLoading, onConnect, onMint, onSuccess }) {
  const { getAccessToken } = useAuth();
  const input = useRef(null), sequence = useRef(0);
  const [file, setFile] = useState(null), [preview, setPreview] = useState(""), [verification, setVerification] = useState(null);
  const [checking, setChecking] = useState(false), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(""), [description, setDescription] = useState(""), [price, setPrice] = useState("");
  const [categoryId, setCategoryId] = useState(""), [collectionId, setCollectionId] = useState(""), [categories, setCategories] = useState([]), [collections, setCollections] = useState([]);
  const [declaration, setDeclaration] = useState(false), [evidence, setEvidence] = useState(null), [evidenceType, setEvidenceType] = useState("SOURCE_FILE");
  const [approved, setApproved] = useState(null);
  useEffect(() => { api("/artworks/categories").then(data => setCategories(data.categories || [])).catch(() => {}); getAccessToken().then(token => api("/collections/mine", { token })).then(data => setCollections(data.collections || [])).catch(() => {}); }, [getAccessToken]);
  useEffect(() => { const id = new URLSearchParams(window.location.search).get("verification"); if (!id) return; getAccessToken().then(token => api(`/artworks/verifications/${id}`, { token })).then(data => { const v = data.verification; const ai = v?.moderation?.status; if ((v?.status === "APPROVED" && ["PASSED", "FLAGGED", "BLOCKED"].includes(ai)) || (v?.status === "PASSED" && ai === "PASSED" && new Date(v.expiresAt) > new Date())) setApproved(v); }).catch(() => {}); }, [getAccessToken]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  async function choose(next) {
    const current = ++sequence.current; setVerification(null); setError(""); setFile(null);
    if (!next) { setPreview(""); return; }
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(next.type) || next.size > 25 * 1024 * 1024) { setError("Chỉ nhận ảnh JPG, PNG, WEBP hoặc GIF tối đa 25 MB."); setPreview(""); return; }
    setFile(next); setPreview(URL.createObjectURL(next)); setChecking(true);
    try { if (approved) { const bytes = await crypto.subtle.digest("SHA-256", await next.arrayBuffer()); const hash = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2,"0")).join(""); if (hash === approved.sha256) { if (current === sequence.current) setVerification(approved); return; } }
      const body = new FormData(); body.append("image", next); const token = await getAccessToken(); const result = await api("/artworks/verifications/check", { method: "POST", token, body }); if (current === sequence.current) setVerification(result.verification); }
    catch (cause) { if (current === sequence.current) setError(cause.message || "Chưa thể kiểm tra tác phẩm. Vui lòng thử lại."); }
    finally { if (current === sequence.current) setChecking(false); }
  }
  const ai = verification?.moderation?.status;
  const permitted = (verification?.status === "PASSED" && ai === "PASSED") || (verification?.status === "APPROVED" && ["PASSED", "FLAGGED", "BLOCKED"].includes(ai));
  const needsReview = verification?.status === "REVIEW_REQUIRED" && ai !== "FAILED";
  async function submit(event) {
    event.preventDefault(); setError("");
    if (!file || !verification || !declaration) { setError("Cần ảnh đã kiểm tra và cam kết quyền sử dụng."); return; }
    if (needsReview && !permitted) {
      setBusy(true);
      try { const token = await getAccessToken(); if (evidence) { const body = new FormData(); body.append("file", evidence); body.append("evidenceType", evidenceType); await api(`/artworks/verifications/${verification.id}/evidence`, { method: "POST", token, body }); } await api(`/artworks/verifications/${verification.id}/review-request`, { method: "POST", token, body: { declaration: true } }); setError("Đã gửi hồ sơ kiểm duyệt. Theo dõi trong NFT của tôi."); }
      catch (cause) { setError(cause.message); } finally { setBusy(false); }
      return;
    }
    if (!permitted || !canTransact) { setError("Hãy kết nối đúng ví và mạng trước khi tạo NFT."); return; }
    const body = new FormData(); Object.entries({ image: file, title: title.trim(), description: description.trim(), price: price.trim(), verificationId: verification.id, declaration: "true", categoryId, collectionId }).forEach(([key, value]) => { if (value) body.append(key, value); });
    if (await onMint(body)) onSuccess();
  }
  return <form className="creator-form" onSubmit={submit}>
    <section className="creator-upload-col"><h2>Ảnh tác phẩm</h2><input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={event => choose(event.target.files?.[0])} />
      {!preview ? <div className="creator-drop" role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={event => { if (event.key === "Enter") input.current?.click(); }} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); choose(event.dataTransfer.files?.[0]); }}><FiUploadCloud /><strong>Kéo thả ảnh vào đây</strong><span>hoặc bấm để chọn ảnh · JPG, PNG, WEBP, GIF · tối đa 25 MB</span></div> : <div className="creator-preview"><img src={preview} alt="Xem trước tác phẩm" /><div><span>{file?.name} · {(file?.size / 1024 / 1024).toFixed(2)} MB</span><button type="button" onClick={() => input.current?.click()}>Thay ảnh</button><button type="button" aria-label="Xóa ảnh" onClick={() => choose(null)}><FiX /></button></div></div>}
      <ArtworkVerificationFeedback verification={verification} checking={checking} onRetry={() => file && choose(file)} />
      {needsReview && !permitted && <div className="creator-evidence"><label>Loại bằng chứng<select value={evidenceType} onChange={event => setEvidenceType(event.target.value)}><option value="SOURCE_FILE">File thiết kế gốc</option><option value="CREATION_PROCESS">Quá trình sáng tác</option><option value="LICENSE">Giấy phép sử dụng</option><option value="OTHER">Tài liệu khác</option></select></label><label>Tài liệu bằng chứng<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={event => setEvidence(event.target.files?.[0] || null)} /></label><p>Bằng chứng được lưu riêng tư, không đưa lên IPFS.</p></div>}
      {error && <p className="creator-error" role="status">{error}{!verification && file && <button type="button" onClick={() => choose(file)}>Thử lại</button>}</p>}
    </section>
    <section className="creator-fields"><h2>Thông tin NFT</h2><label>Tên tác phẩm<input required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} placeholder="Đặt tên cho tác phẩm" /></label><label>Mô tả<textarea maxLength={1000} rows={5} value={description} onChange={event => setDescription(event.target.value)} placeholder="Câu chuyện của tác phẩm" /></label><label>Danh mục<select value={categoryId} onChange={event => setCategoryId(event.target.value)}><option value="">Chọn danh mục</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Bộ sưu tập<select value={collectionId} onChange={event => setCollectionId(event.target.value)}><option value="">Không thuộc bộ sưu tập</option>{collections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Giá dự kiến khi đăng bán (ETH, không bắt buộc)<input inputMode="decimal" value={price} onChange={event => setPrice(event.target.value)} /></label><p className="creator-note">Tạo NFT trước, đăng bán sau. Giá dự kiến không tự động niêm yết.</p><label className="creator-declaration"><input type="checkbox" checked={declaration} onChange={event => setDeclaration(event.target.checked)} />Tôi xác nhận mình là tác giả hoặc có quyền sử dụng hợp pháp đối với tác phẩm này. Tôi chịu trách nhiệm về thông tin và quyền sở hữu trí tuệ liên quan đến tác phẩm được phát hành.</label><button className="button primary" type="submit" disabled={busy || checking || isLoading || !verification || !declaration || (!permitted && !needsReview)}>{busy || isLoading ? "Đang xử lý..." : needsReview && !permitted ? "Gửi yêu cầu kiểm duyệt" : "Tạo NFT"}</button>{!currentAccount && <button type="button" className="text-link" onClick={onConnect}>Kết nối MetaMask</button>}</section>
  </form>;
}
