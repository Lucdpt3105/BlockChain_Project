import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getApiData, getArtworkImage } from "../../lib/server-api";
import BuyArtworkAction from "../../../src/components/BuyArtworkAction";

export const dynamic = "force-dynamic";

async function artworkById(id) {
  const data = await getApiData(`/artworks/${encodeURIComponent(id)}`);
  return data?.artwork || null;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const artwork = await artworkById(id);
  return { title: artwork?.title || "Không tìm thấy tác phẩm", description: artwork?.description || "Chi tiết tác phẩm NFT trên ArtMarket." };
}

export default async function ArtworkDetailPage({ params }) {
  const { id } = await params;
  const artwork = await artworkById(id);
  if (!artwork) notFound();
  const image = getArtworkImage(artwork.thumbnailUrl);

  return (
    <main className="content-width editorial-page detail-page">
      <Link className="text-link" href="/collections">← Quay lại bộ sưu tập</Link>
      {image && <div className="detail-image"> <Image src={image} alt={artwork.title} fill priority sizes="(max-width: 800px) 100vw, 60vw" /> </div>}
      <p className="section-index">TÁC PHẨM NFT · #{artwork.tokenId ?? "Chưa mint"}</p>
      <h1>{artwork.title}</h1>
      <p className="page-intro">{artwork.description || "Tác phẩm được giới thiệu trên ArtMarket."}</p>
      <dl className="detail-facts">
        <div><dt>Tác giả</dt><dd><Link href={`/artists/${artwork.artist?.walletAddress || "unknown"}`}>{artwork.artist?.username || artwork.artist?.walletAddress || "Chưa cập nhật"}</Link></dd></div>
        <div><dt>Chủ sở hữu</dt><dd>{artwork.owner?.walletAddress || "Chưa cập nhật"}</dd></div>
        <div><dt>Giá hiện tại</dt><dd>{artwork.status === "LISTED" ? `${artwork.price} ETH` : "Chưa mở bán"}</dd></div>
        <div><dt>Trạng thái</dt><dd>{artwork.status === "LISTED" ? "Đang mở bán" : "Chưa niêm yết"}</dd></div>
      </dl>
      <BuyArtworkAction artwork={artwork} />
    </main>
  );
}
