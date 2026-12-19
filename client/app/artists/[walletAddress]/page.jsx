import Link from "next/link";
import { notFound } from "next/navigation";
import { getApiData } from "../../lib/server-api";
import { absoluteUrl } from "../../lib/seo";
import { assetUrl } from "../../../src/utils/api";
import ArtworkImage from "../../../src/components/ArtworkImage";
import { ArrowUpRight, Frame, Hexagon } from "lucide-react";
import ArtistFollow from "../../../src/components/ArtistFollow";

export const dynamic = "force-dynamic";

async function profileByAddress(address) {
  const data = await getApiData(`/users/${encodeURIComponent(address)}`);
  return data?.user || null;
}

export async function generateMetadata({ params }) {
  const { walletAddress } = await params;
  const user = await profileByAddress(walletAddress);
  if (!user) return { title: "Không tìm thấy nghệ sĩ", robots: { index: false } };
  const title = user.username || "Hồ sơ nghệ sĩ";
  const description = user.bio || `Tác phẩm của ${title} trên KRYPT.`;
  const url = absoluteUrl(`/artists/${walletAddress}`);
  return { title, description, ...(url ? { alternates: { canonical: url }, openGraph: { title: `${title} | KRYPT`, description, url, images: [{ url: absoluteUrl("/opengraph-image") }] } } : {}) };
}

export default async function ArtistPage({ params }) {
  const { walletAddress } = await params;
  const user = await profileByAddress(walletAddress);
  if (!user) notFound();
  const artworks = user.createdArtworks || [];

  return (
    <main className="content-width editorial-page artist-page">
      <p className="section-index">HỒ SƠ NGHỆ SĨ</p>
      <div className="artist-intro"><div className="artist-portrait">{user.avatarUrl ? <img src={assetUrl(user.avatarUrl)} alt="" /> : <span>{(user.username || "K").charAt(0).toUpperCase()}</span>}</div><div><h1>{user.username || "Nghệ sĩ ArtMarket"}</h1><ArtistFollow artistId={user.id} /></div></div>
      <p className="page-intro">{user.bio || user.walletAddress}</p>
      <section className="profile-artworks">
        <div className="artist-section-heading"><h2>Tác phẩm đã tạo <span>({artworks.length})</span></h2><Link href="/gallery">Khám phá Gallery <ArrowUpRight size={16} /></Link></div>
        <div className="artwork-grid">
          {artworks.map((artwork) => <Link className="artwork-card artist-artwork-card" key={artwork.id} href={`/artworks/${artwork.id}`}><div className="artwork-placeholder"><ArtworkImage artwork={artwork} retry={false} sizes="(max-width: 600px) 100vw, (max-width: 1000px) 50vw, 33vw" /><span className="artwork-kind-badge">{artwork.tokenId != null ? <Hexagon size={13} /> : <Frame size={13} />}{artwork.tokenId != null ? `NFT #${artwork.tokenId}` : "Trưng bày"}</span></div><div className="artwork-body"><h3>{artwork.title}</h3><span className="artist-card-link">Xem tác phẩm <ArrowUpRight size={16} /></span></div></Link>)}
        </div>
        {!artworks.length && <p className="artist-empty">Nghệ sĩ chưa có tác phẩm công khai. Hãy quay lại sau nhé.</p>}
      </section>
    </main>
  );
}
