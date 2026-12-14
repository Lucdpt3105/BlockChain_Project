import Link from "next/link";
import "../../../src/artwork-detail.css";

export default function ArtworkNotFound() {
  return <main className="nft-detail-page nft-detail-error"><div className="content-width"><h1>Không tìm thấy tác phẩm</h1><p>NFT này không tồn tại hoặc đã bị xóa.</p><Link href="/collections" className="button primary">Về bộ sưu tập</Link></div></main>;
}
