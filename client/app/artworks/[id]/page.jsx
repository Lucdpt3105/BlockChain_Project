import Link from "next/link";
import { notFound } from "next/navigation";
import { getApiData, getApiResult } from "../../lib/server-api";
import ArtworkDetail from "../../../src/components/ArtworkDetail";
import { absoluteUrl, jsonLd, publicImage } from "../../lib/seo";
import "../../../src/artwork-detail.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const data = await getApiData(`/artworks/${encodeURIComponent(id)}`);
  const artwork = data?.artwork;
  if (!artwork) return { title: "Không tìm thấy tác phẩm", robots: { index: false, follow: false } };
  const description = (artwork.description || `Tác phẩm ${artwork.title} trên KRYPT.`).slice(0, 240);
  const url = absoluteUrl(`/artworks/${id}`);
  const image = publicImage(artwork.originalIpfsCid) || absoluteUrl("/opengraph-image");
  return { title: artwork.title, description, ...(url ? { alternates: { canonical: url } } : {}), openGraph: { title: `${artwork.title} | KRYPT`, description, type: "article", ...(url ? { url } : {}), ...(image ? { images: [{ url: image, alt: artwork.title }] } : {}) }, twitter: { card: "summary_large_image", title: artwork.title, description, ...(image ? { images: [image] } : {}) } };
}

export default async function ArtworkDetailPage({ params }) {
  const { id } = await params;
  const result = await getApiResult(`/artworks/${encodeURIComponent(id)}`);
  if (result.status === 404) notFound();
  if (!result.data?.artwork) return <main className="nft-detail-page nft-detail-error"><div className="content-width"><h1>Không tải được tác phẩm</h1><p>Máy chủ chưa phản hồi. Hãy thử lại.</p><Link href={`/artworks/${encodeURIComponent(id)}`} className="button primary">Thử lại</Link></div></main>;
  const artwork = result.data.artwork;
  const url = absoluteUrl(`/artworks/${id}`);
  const image = publicImage(artwork.originalIpfsCid);
  const data = url ? { "@context": "https://schema.org", "@type": "VisualArtwork", name: artwork.title, description: artwork.description || undefined, url, image: image || undefined, creator: artwork.artist?.username ? { "@type": "Person", name: artwork.artist.username } : undefined, identifier: artwork.tokenId == null ? artwork.id : String(artwork.tokenId) } : null;
  const crumbs = url ? { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Trang chủ", item: absoluteUrl("/") }, { "@type": "ListItem", position: 2, name: artwork.title, item: url }] } : null;
  return <>{data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd([data, crumbs]) }} />}<ArtworkDetail artwork={artwork} /></>;
}
