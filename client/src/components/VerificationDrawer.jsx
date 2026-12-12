"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FiX } from "react-icons/fi";
import { api, assetUrl } from "../utils/api";

const statusLabels = { PASSED: "Đạt kiểm tra", APPROVED: "Đã qua kiểm duyệt", REVIEW_REQUIRED: "Chờ kiểm duyệt", REJECTED: "Không được phê duyệt", FAILED: "Kiểm tra thất bại" };
const moderationLabels = { PASSED: "Đã kiểm duyệt nội dung", FLAGGED: "Phát hiện dấu hiệu nhạy cảm", BLOCKED: "Nội dung tạm bị chặn", FAILED: "Kiểm tra thất bại", PENDING: "Đang kiểm tra", NOT_CHECKED: "Chưa kiểm duyệt" };
const duplicateLabels = { PASSED: "Không phát hiện bản trùng", EXACT_DUPLICATE: "Phát hiện file trùng lặp", HIGH_SIMILARITY: "Phát hiện hình ảnh rất tương đồng", POTENTIAL_DUPLICATE: "Phát hiện hình ảnh tương đồng" };

export default function VerificationDrawer({ id, getAccessToken, onClose }) {
  const [item, setItem] = useState(null), [error, setError] = useState("");
  const [privatePreview, setPrivatePreview] = useState("");
  const [evidenceFile, setEvidenceFile] = useState(null), [evidenceType, setEvidenceType] = useState("SOURCE_FILE"), [evidenceCount, setEvidenceCount] = useState(0);
  useEffect(() => {
    let active = true, objectUrl = "";
    getAccessToken().then(async token => {
      const data = await api(`/artworks/verifications/${id}`, { token });
      if (active) setItem(data.verification);
      if (data.verification?.hasPrivatePreview) {
        const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
        const response = await fetch(`${base}/api/artworks/verifications/${id}/preview`, { headers: { Authorization: `Bearer ${token}` } });
        if (response.ok) { objectUrl = URL.createObjectURL(await response.blob()); if (active) setPrivatePreview(objectUrl); else URL.revokeObjectURL(objectUrl); }
      }
    }).catch(cause => { if (active) setError(cause.message); });
    const escape = event => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", escape);
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); window.removeEventListener("keydown", escape); };
  }, [id, getAccessToken, onClose]);
  async function uploadEvidence() {
    if (!evidenceFile) return;
    try { const token = await getAccessToken(); const body = new FormData(); body.append("file", evidenceFile); body.append("evidenceType", evidenceType); await api(`/artworks/verifications/${id}/evidence`, { method: "POST", token, body }); setEvidenceCount(value => value + 1); setEvidenceFile(null); }
    catch (cause) { setError(cause.message); }
  }
  return <div className="studio-overlay" onClick={onClose}><aside className="studio-drawer" role="dialog" aria-modal="true" aria-label="Kết quả kiểm tra" onClick={event => event.stopPropagation()}>
    <button type="button" className="studio-close" onClick={onClose} aria-label="Đóng"><FiX /></button><h2>Kết quả kiểm tra</h2>
    {error && <p role="alert">{error}</p>}{!item && !error && <p>Đang tải hồ sơ...</p>}
    {item && <>{(privatePreview || item.thumbnailUrl) && <img className="studio-drawer-art" src={privatePreview || assetUrl(item.thumbnailUrl)} alt="Tác phẩm đã kiểm tra" />}
      <div className="moderation-drawer-facts"><div><span>Trạng thái tổng hợp</span><strong>{statusLabels[item.status] || item.status}</strong></div><div><span>Kiểm tra trùng lặp</span><strong>{duplicateLabels[item.result] || item.result}</strong></div><div><span>Kiểm duyệt nội dung AI</span><strong>{moderationLabels[item.moderation?.status] || "Chưa kiểm duyệt"}</strong></div><div><span>Thời gian kiểm tra</span><strong>{new Date(item.checkedAt).toLocaleString("vi-VN")}</strong></div></div>
      {item.moderation?.reason && <p className="moderation-drawer-reason">{item.moderation.reason}</p>}
      <h3>Tác phẩm tương đồng</h3>{item.matches?.length ? item.matches.map(match => <Link className="studio-match" key={match.artwork.id} href={`/artworks/${match.artwork.id}`}><img src={assetUrl(match.artwork.thumbnailUrl)} alt="" /><span>{match.artwork.title}<small>{match.similarity.toFixed(1)}% bit tương đồng</small></span></Link>) : <p>Không phát hiện tác phẩm tương đồng.</p>}
      <h3>Bằng chứng đã gửi</h3><p>{(item.evidence?.length || 0) + evidenceCount} tài liệu</p>{item.status === "REVIEW_REQUIRED" && <div className="creator-evidence"><select value={evidenceType} onChange={event => setEvidenceType(event.target.value)} aria-label="Loại bằng chứng"><option value="SOURCE_FILE">File thiết kế gốc</option><option value="CREATION_PROCESS">Quá trình sáng tác</option><option value="LICENSE">Giấy phép sử dụng</option><option value="OTHER">Tài liệu khác</option></select><input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={event => setEvidenceFile(event.target.files?.[0] || null)} aria-label="Tệp bằng chứng" /><button type="button" className="button primary" disabled={!evidenceFile} onClick={uploadEvidence}>Bổ sung bằng chứng</button></div>}
      {item.reviewReason && <p>Lý do quyết định: {item.reviewReason}</p>}
      <details className="moderation-drawer-technical"><summary>Thông tin kỹ thuật</summary><div>SHA-256: <code>{item.sha256}</code></div><div>pHash: <code>{item.pHash}</code></div>{item.moderation?.modelName && <div>Model: {item.moderation.modelName}</div>}{item.moderation?.policyVersion && <div>Chính sách: {item.moderation.policyVersion}</div>}</details>
    </>}
  </aside></div>;
}
