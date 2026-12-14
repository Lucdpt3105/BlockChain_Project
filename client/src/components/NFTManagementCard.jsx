"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { assetUrl } from "../utils/api";
import { formatEthPrice } from "../utils/formatEthPrice";

export default function NFTManagementCard({ artwork, ownedVariant, pending, canManage, isLoading, onManage, onRetrySync }) {
  const [expanded, setExpanded] = useState(false);
  const [price, setPrice] = useState(Number(artwork.price) > 0 ? String(artwork.price) : "0.1");
  const [error, setError] = useState("");
  const primary = assetUrl(artwork.thumbnailUrl || artwork.originalIpfsCid);
  const [source, setSource] = useState(primary);
  useEffect(() => setSource(primary), [primary]);
  const minted = artwork.tokenId != null;
  const exhibition = !minted && artwork.status === "DRAFT";
  const listed = minted && artwork.status === "LISTED";
  const manageable = minted && canManage;
  const label = pending ? "Đang xác nhận mint" : exhibition ? "Đang trưng bày" : listed ? "Đang mở bán" : minted ? "Đã tạo NFT" : "Chờ mint";
  async function submit(action) {
    setError("");
    if (action !== "cancel" && (!/^\d+(\.\d{1,18})?$/.test(price) || Number(price) <= 0)) { setError("Giá ETH phải lớn hơn 0 và có tối đa 18 chữ số thập phân."); return; }
    const ok = await onManage(artwork, action, price);
    if (ok) setExpanded(false);
    else setError("Giao dịch chưa hoàn tất. Hãy kiểm tra thông báo ví.");
  }
  return <article className="nft-manage-card">
    <div className="nft-manage-top"><span className={`nft-manage-status tone-${pending ? "pending" : minted || exhibition ? "success" : "muted"}`}><i aria-hidden="true" />{label}</span></div>
    <div className="nft-manage-image">{source ? <img src={source} alt={artwork.title} onError={() => { const fallback = assetUrl(artwork.originalIpfsCid); setSource(source !== fallback ? fallback : ""); }} /> : <span className="nft-manage-image-fallback">Không tải được ảnh</span>}</div>
    <div className="nft-manage-copy"><h3>{artwork.title}</h3><p className="nft-manage-token">{minted ? `Token #${artwork.tokenId}` : exhibition ? "Chưa tạo NFT · Không mở bán" : "Chưa ghi nhận giao dịch mint"}</p>{ownedVariant && <p className="nft-manage-artist">Nghệ sĩ: {artwork.artist?.username || artwork.artist?.walletAddress || "Chưa cập nhật"}</p>}</div>
    <div className="nft-manage-bottom"><div className="nft-manage-value">{listed ? <strong>{formatEthPrice(artwork.price)} ETH</strong> : <span>{exhibition ? "Trưng bày miễn phí" : minted ? "Chưa niêm yết" : "Chờ hoàn tất"}</span>}</div>
      {pending && <button type="button" className="nft-manage-cta secondary" onClick={onRetrySync} disabled={isLoading}>Đồng bộ giao dịch đã gửi</button>}
      {expanded && manageable && <form className="nft-manage-editor" onSubmit={event => { event.preventDefault(); submit(listed ? "update" : "list"); }}><label htmlFor={`nft-price-${artwork.id}`}>Giá bán (ETH)</label><input id={`nft-price-${artwork.id}`} value={price} onChange={event => setPrice(event.target.value)} inputMode="decimal" /><div><button type="submit" disabled={isLoading}>{listed ? "Cập nhật giá" : "Xác nhận đăng bán"}</button>{listed && <button type="button" disabled={isLoading} onClick={() => submit("cancel")}>Hủy niêm yết</button>}</div></form>}
      {error && <p className="nft-manage-error" role="alert">{error}</p>}
      {manageable && <button type="button" className="nft-manage-cta primary" disabled={isLoading} onClick={() => setExpanded(value => !value)}>{listed ? "Quản lý niêm yết" : "Đăng bán NFT"}</button>}
      {(minted || exhibition) && <Link className="nft-manage-cta secondary" href={`/artworks/${artwork.id}`}>{exhibition ? "Xem tác phẩm / Tạo NFT" : "Xem chi tiết NFT"}</Link>}
      {!minted && !exhibition && !pending && <p>Chưa có NFT được xác nhận. Kiểm tra lịch sử ví trước khi tạo lại tác phẩm.</p>}
    </div>
  </article>;
}
