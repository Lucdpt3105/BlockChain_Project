"use client";

import Link from "next/link";
import { assetUrl } from "../utils/api";

const steps = [
  "Kiểm tra điều kiện phát hành", "Xác nhận quyền sử dụng tác phẩm",
  "Lưu trữ hình ảnh trên IPFS", "Khởi tạo NFT Metadata",
  "Chờ xác nhận MetaMask", "Chờ xác nhận Blockchain",
  "Đồng bộ dữ liệu", "Hoàn tất phát hành NFT",
];

export default function MintProgressModal({ progress, error, onRetrySync, onClose }) {
  if (!progress || progress.status === "idle") return null;
  const done = progress.status === "completed";
  return <div className="mint-progress-backdrop" role="dialog" aria-modal="true" aria-labelledby="mint-progress-title">
    <div className="mint-progress-card">
      {progress.status !== "processing" && <button type="button" className="mint-progress-close" onClick={onClose} aria-label="Đóng tiến trình">×</button>}
      <h2 id="mint-progress-title">{done ? "NFT đã được phát hành" : progress.status === "failed" ? "Cần kiểm tra giao dịch" : "Đang phát hành NFT"}</h2>
      <ol>{steps.map((label, index) => {
        const number = index + 1;
        const state = done || number < progress.step ? "completed" : number === progress.step ? progress.status === "failed" ? "failed" : "processing" : "pending";
        return <li key={label} className={`mint-step-${state}`}><span>{number}</span>{label}<small>{state === "completed" ? "Hoàn tất" : state === "processing" ? "Đang xử lý" : state === "failed" ? "Cần xử lý" : "Chờ"}</small></li>;
      })}</ol>
      {progress.gas && <p>Phí gas ước tính: {progress.gas} ETH · Số dư: {progress.balance} ETH. Phí thực tế có thể thay đổi.</p>}
      {progress.txHash && <p className="mint-tx">Tx: <code>{progress.txHash}</code></p>}
      {progress.status === "failed" && <><p role="alert">{error || "Không thể hoàn tất. Kiểm tra trạng thái giao dịch trước khi thử lại."}</p>{progress.txHash && <button type="button" className="button secondary" onClick={onRetrySync}>Đồng bộ giao dịch cũ</button>}</>}
      {done && <div className="mint-complete">{progress.result?.artwork?.thumbnailUrl && <img src={assetUrl(progress.result.artwork.thumbnailUrl)} alt={progress.result.artwork.title} />}<strong>{progress.result?.artwork?.title}</strong><span>Token #{progress.result?.artwork?.tokenId ?? "—"}</span><div><Link className="button primary" href={`/artworks/${progress.result.artwork.id}`}>Xem NFT</Link><Link className="button secondary" href="/dashboard/collection">NFT của tôi</Link><Link className="button secondary" href="/dashboard/collection?tab=unlisted">Đăng bán NFT</Link></div></div>}
    </div>
  </div>;
}
