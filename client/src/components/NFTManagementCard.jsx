"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FiAlertTriangle, FiClock, FiCopy, FiMoreHorizontal, FiShield } from "react-icons/fi";
import { assetUrl } from "../utils/api";
import { formatEthPrice } from "../utils/formatEthPrice";

const verificationLabels = {
  PASSED: "Đạt kiểm tra trùng lặp",
  APPROVED: "Đã qua kiểm duyệt",
  REVIEW_REQUIRED: "Phát hiện tương đồng",
  REJECTED: "Không được phê duyệt",
  FAILED: "Kiểm tra thất bại",
};

function ArtworkImage({ artwork, getAccessToken }) {
  const primary = assetUrl(artwork.originalIpfsCid || artwork.thumbnailUrl);
  const thumbnail = assetUrl(artwork.thumbnailUrl);
  const [source, setSource] = useState(primary || "");
  const [loading, setLoading] = useState(Boolean(primary || artwork.hasPrivatePreview));
  useEffect(() => { setSource(primary || ""); setLoading(Boolean(primary || artwork.hasPrivatePreview)); }, [primary, artwork.hasPrivatePreview]);
  useEffect(() => {
    if (!artwork.verificationOnly || !artwork.hasPrivatePreview) return;
    let active = true, objectUrl = "";
    getAccessToken().then(async token => {
      const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
      const response = await fetch(`${base}/api/artworks/verifications/${artwork.id}/preview`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Ảnh xem trước không còn sẵn sàng.");
      objectUrl = URL.createObjectURL(await response.blob());
      if (active) setSource(objectUrl); else URL.revokeObjectURL(objectUrl);
    }).catch(() => { if (active) setLoading(false); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [artwork.id, artwork.verificationOnly, artwork.hasPrivatePreview, getAccessToken]);
  const fallback = () => { if (source !== thumbnail && thumbnail) setSource(thumbnail); else { setSource(""); setLoading(false); } };
  return <div className="nft-manage-image">{loading && <span className="nft-manage-image-loading" aria-label="Đang tải ảnh" />}{source ? <img src={source} alt={artwork.title || artwork.originalName || "Tác phẩm"} onLoad={() => setLoading(false)} onError={fallback} /> : <span className="nft-manage-image-fallback">Không có ảnh xem trước</span>}</div>;
}

function StatusIndicator({ artwork, pending }) {
  const check = artwork.verifications?.[0];
  let tone = "muted", label = "Bản nháp";
  if (pending) { tone = "pending"; label = "Đang xác nhận mint"; }
  else if (check?.verificationStatus === "REVIEW_REQUIRED") { tone = "warning"; label = "Chờ kiểm duyệt"; }
  else if (check?.verificationResult === "EXACT_DUPLICATE" || check?.verificationStatus === "REJECTED" || check?.verificationStatus === "FAILED") { tone = "error"; label = "Cần xem xét"; }
  else if (artwork.tokenId != null && artwork.status === "LISTED") { tone = "success"; label = "Đang mở bán"; }
  else if (artwork.tokenId != null) { tone = "success"; label = artwork.ownedVariant ? "Đang sở hữu" : "Đã phát hành"; }
  return <span className={`nft-manage-status tone-${tone}`}><i aria-hidden="true" />{label}</span>;
}

function VerificationIndicator({ verification }) {
  const status = verification?.verificationStatus;
  const result = verification?.verificationResult;
  const tone = status === "PASSED" || status === "APPROVED" ? "success" : result === "EXACT_DUPLICATE" || status === "FAILED" || status === "REJECTED" ? "error" : status === "REVIEW_REQUIRED" ? "warning" : "muted";
  const Icon = tone === "success" ? FiShield : tone === "warning" || tone === "error" ? FiAlertTriangle : FiClock;
  return <span className={`nft-manage-verification tone-${tone}`}><Icon aria-hidden="true" />{result === "EXACT_DUPLICATE" && status !== "APPROVED" ? "Phát hiện file trùng lặp" : verificationLabels[status] || "Chưa kiểm tra"}</span>;
}

function ContentIndicator({ verification }) {
  const status = verification?.contentModerationStatus || "NOT_CHECKED";
  const reviewed = verification?.verificationStatus === "APPROVED";
  const label = reviewed && ["FLAGGED", "BLOCKED"].includes(status) ? "Đã qua kiểm duyệt" : ({ PASSED: "Đã kiểm duyệt nội dung", PENDING: "Đang kiểm tra nội dung", FLAGGED: "Chờ kiểm duyệt nội dung", BLOCKED: "Phát hiện nội dung không phù hợp", FAILED: "Kiểm tra nội dung thất bại", NOT_CHECKED: "Chưa kiểm duyệt nội dung" })[status];
  const tone = reviewed || status === "PASSED" ? "success" : status === "FLAGGED" ? "warning" : status === "BLOCKED" || status === "FAILED" ? "error" : "muted";
  const Icon = tone === "success" ? FiShield : tone === "warning" || tone === "error" ? FiAlertTriangle : FiClock;
  return <span className={`nft-manage-verification tone-${tone}`}><Icon aria-hidden="true" />{label}</span>;
}

export default function NFTManagementCard({ artwork, ownedVariant = false, pending, canManage, isLoading, getAccessToken, onManage, onViewVerification, onRetrySync, onDelete }) {
  const [expanded, setExpanded] = useState(false);
  const [price, setPrice] = useState(String(artwork.price || ""));
  const [copyState, setCopyState] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const check = artwork.verifications?.[0];
  const minted = artwork.tokenId != null;
  const listed = minted && artwork.status === "LISTED";
  const manageable = minted && artwork.ownerIsCurrentUser && canManage;
  const needsReview = check?.verificationStatus === "REVIEW_REQUIRED" || check?.verificationStatus === "REJECTED" || check?.verificationStatus === "FAILED" || (check?.verificationResult === "EXACT_DUPLICATE" && check?.verificationStatus !== "APPROVED");
  const contentStatus = check?.contentModerationStatus;
  const canResumeCheck = artwork.verificationOnly && ((check?.verificationStatus === "APPROVED" && ["PASSED", "FLAGGED", "BLOCKED"].includes(contentStatus)) || (check?.verificationStatus === "PASSED" && contentStatus === "PASSED" && new Date(artwork.expiresAt) > new Date()));
  const title = artwork.title || artwork.originalName || "Hồ sơ kiểm tra ảnh";
  const item = { ...artwork, ownedVariant };
  async function submit(action) {
    setError("");
    if (action !== "cancel" && !/^\d+(\.\d{1,18})?$/.test(price)) { setError("Giá ETH không hợp lệ."); return; }
    const ok = await onManage(artwork, action, price);
    if (ok) setExpanded(false);
    else setError("Giao dịch chưa hoàn tất. Hãy kiểm tra thông báo ví.");
  }
  async function copyToken() { try { await navigator.clipboard.writeText(String(artwork.tokenId)); setCopyState(true); setTimeout(() => setCopyState(false), 1800); } catch { /* Clipboard unavailable. */ } }
  async function deleteDraft() {
    if (!window.confirm(`Xóa "${title}"? Bản nháp và hồ sơ kiểm tra liên quan sẽ bị xóa khỏi KRYPT. Thao tác này không thể hoàn tác.`)) return;
    setDeleting(true); setError("");
    try { await onDelete(artwork); } catch (cause) { setError(cause.message || "Không thể xóa bản nháp."); setDeleting(false); }
  }
  return <article className="nft-manage-card">
    <div className="nft-manage-top"><StatusIndicator artwork={item} pending={pending} /><details className="nft-manage-menu"><summary aria-label={`Thao tác với ${title}`}><FiMoreHorizontal /></summary><div role="menu">{minted && <><Link role="menuitem" href={`/artworks/${artwork.id}`}>Xem chi tiết NFT</Link><Link role="menuitem" href={`/artworks/${artwork.id}#history`}>Lịch sử giao dịch</Link><button type="button" role="menuitem" onClick={copyToken}><FiCopy /> {copyState ? "Đã sao chép" : "Sao chép Token ID"}</button></>}{check && <button type="button" role="menuitem" onClick={() => onViewVerification(check.id)}>Xem kết quả kiểm tra</button>}{manageable && <button type="button" role="menuitem" onClick={() => setExpanded(true)}>{listed ? "Quản lý niêm yết" : "Đăng bán NFT"}</button>}{!minted && !pending && !ownedVariant && onDelete && <button type="button" role="menuitem" disabled={deleting} onClick={deleteDraft}>{deleting ? "Đang xóa…" : "Xóa bản nháp"}</button>}</div></details></div>
    <ArtworkImage artwork={artwork} getAccessToken={getAccessToken} />
    <div className="nft-manage-copy"><h3 title={title}>{title}</h3><p className="nft-manage-token">{minted ? `Token #${artwork.tokenId}` : pending ? "Giao dịch mint đã gửi" : "Chưa phát hành NFT"}</p>{ownedVariant && <p className="nft-manage-artist">Nghệ sĩ: {artwork.artist?.username || artwork.artist?.walletAddress || "Chưa cập nhật"}</p>}<VerificationIndicator verification={check} /><ContentIndicator verification={check} /></div>
    <div className="nft-manage-bottom"><div className="nft-manage-value">{pending ? <span>Đang chờ blockchain xác nhận</span> : needsReview ? <span>{check?.verificationStatus === "REVIEW_REQUIRED" ? "Đang chờ xử lý" : "Cần xem kết quả kiểm tra"}</span> : listed ? <strong>{formatEthPrice(artwork.price)} ETH</strong> : minted ? <span>Chưa niêm yết</span> : <span>{artwork.verificationOnly ? "Chưa phát hành" : "Chưa ghi nhận giao dịch mint"}</span>}</div>
      {pending?.txHash && <details className="nft-manage-tx"><summary>Xem mã giao dịch</summary><code>{pending.txHash}</code></details>}
      {expanded && manageable && <div className="nft-manage-editor"><label htmlFor={`nft-price-${artwork.id}`}>Giá bán (ETH)</label><input id={`nft-price-${artwork.id}`} value={price} onChange={event => setPrice(event.target.value)} inputMode="decimal" /><div>{listed ? <><button type="button" disabled={isLoading} onClick={() => submit("update")}>Cập nhật giá</button><button type="button" disabled={isLoading} onClick={() => submit("cancel")}>Hủy niêm yết</button></> : <button type="button" disabled={isLoading} onClick={() => submit("list")}>Xác nhận đăng bán</button>}</div></div>}
      {error && <p className="nft-manage-error" role="alert">{error}</p>}
      {pending ? <button className="nft-manage-cta secondary" type="button" onClick={onRetrySync} disabled={isLoading}>Đồng bộ trạng thái giao dịch</button> : needsReview && check ? <button className="nft-manage-cta secondary" type="button" onClick={() => onViewVerification(check.id)}>Xem kết quả kiểm tra</button> : canResumeCheck ? <Link className="nft-manage-cta primary" href={`/create?verification=${check.id}`}>Tiếp tục tạo NFT</Link> : manageable ? <button className={`nft-manage-cta ${listed ? "secondary" : "primary"}`} type="button" onClick={() => setExpanded(value => !value)}>{listed ? "Quản lý niêm yết" : "Đăng bán NFT"}</button> : minted ? <Link className="nft-manage-cta secondary" href={`/artworks/${artwork.id}`}>Xem chi tiết NFT</Link> : <Link className="nft-manage-cta secondary" href={artwork.verificationOnly ? "/create" : `/artworks/${artwork.id}`}>{artwork.verificationOnly ? "Tạo NFT mới" : "Xem bản nháp"}</Link>}
    </div>
  </article>;
}
