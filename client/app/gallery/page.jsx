import Link from "next/link";
import Image from "next/image";
import { getApiData, getArtworkImage } from "../lib/server-api";

export const dynamic = "force-dynamic";
export const metadata = { title: "Khám phá tác phẩm", robots: { index: false, follow: true } };

export default async function GalleryPage() {
  const data = await getApiData("/artworks");
  const artworks = data?.artworks || [];

  return (
    <main className="content-width editorial-page">
      <p className="section-index">BỘ SƯU TẬP</p>
      <h1>Khám phá tác phẩm</h1>
      <p className="page-intro">Tác phẩm trưng bày và NFT của cộng đồng ArtMarket.</p>
      {artworks.length ? (
        <div className="artwork-grid">
          {artworks.map((artwork) => {
            const image = getArtworkImage(artwork.thumbnailUrl);
            return (
              <Link className="artwork-card server-artwork-card" href={`/artworks/${artwork.id}`} key={artwork.id}>
                <div className="artwork-placeholder">
                  {image && <Image src={image} alt={artwork.title} fill sizes="(max-width: 640px) 100vw, (max-width: 900px) 50vw, 33vw" />}
                  <span className="token-number">{artwork.tokenId ? `#${artwork.tokenId}` : "Trưng bày"}</span>
                </div>
                <div className="artwork-body">
                  <div className="row"><h2>{artwork.title}</h2><strong>{artwork.status === "LISTED" ? <>{String(artwork.price)} <small>ETH</small></> : artwork.tokenId ? "NFT" : "Trưng bày"}</strong></div>
                  <p className="owner">{artwork.artist?.username || artwork.artist?.walletAddress}</p>
                </div>
              </Link>
            );
          })}
        </div>
      ) : <p className="page-state">Chưa có tác phẩm trưng bày. Hãy quay lại sau.</p>}
    </main>
  );
}
