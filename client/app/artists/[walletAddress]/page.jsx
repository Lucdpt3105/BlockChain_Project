import Link from "next/link";
import { notFound } from "next/navigation";
import { getApiData } from "../../lib/server-api";
import { absoluteUrl } from "../../lib/seo";
import { getArtworkImage } from "../../lib/server-api";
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
    <main className="content-width editorial-page">
      <p className="section-index">HỒ SƠ NGHỆ SĨ</p>
      <div className="artist-intro">{user.avatarUrl && <img src={getArtworkImage(user.avatarUrl)} alt="" />}<div><h1>{user.username || "Nghệ sĩ ArtMarket"}</h1><ArtistFollow artistId={user.id} /></div></div>
      <p className="page-intro">{user.bio || user.walletAddress}</p>
      <section className="profile-artworks">
        <h2>Tác phẩm đã tạo ({artworks.length})</h2>
        <div className="artwork-grid">
          {artworks.map((artwork) => <Link className="artwork-card" key={artwork.id} href={`/artworks/${artwork.id}`}><div className="artwork-placeholder">{artwork.thumbnailUrl && <img src={getArtworkImage(artwork.thumbnailUrl)} alt={artwork.title} />}</div><div className="artwork-body"><h3>{artwork.title}</h3><p className="owner">{artwork.tokenId ? `NFT #${artwork.tokenId}` : "Trưng bày"}</p></div></Link>)}
        </div>
      </section>
    </main>
  );
}
