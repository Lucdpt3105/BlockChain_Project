import Link from "next/link";
import { notFound } from "next/navigation";
import { getApiData } from "../../lib/server-api";
import { MarketplaceArtworkCard } from "../../../src/components/MarketplaceCards";
import { Navbar } from "../../../src/components/Navbar";
import { absoluteUrl, jsonLd } from "../../lib/seo";

export const dynamic = "force-dynamic";

async function getCollection(id, nftOnly = false) {
  const data = await getApiData(`/collections/${encodeURIComponent(id)}${nftOnly ? "?nftOnly=1" : ""}`);
  return data?.collection || null;
}

export async function generateMetadata({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const collection = await getCollection(id, query?.nftOnly === "1");
  if (!collection) return { title: "Không tìm thấy bộ sưu tập", robots: { index: false } };
  const description = collection.description || `Bộ sưu tập ${collection.name} trên KRYPT.`;
  const url = absoluteUrl(`/collections/${id}`);
  return { title: collection.name, description, ...(url ? { alternates: { canonical: url }, openGraph: { title: `${collection.name} | KRYPT`, description, url, images: [{ url: absoluteUrl("/opengraph-image") }] } } : {}) };
}

export default async function CollectionDetailPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const collection = await getCollection(id, query?.nftOnly === "1");
  if (!collection) notFound();
  const url = absoluteUrl(`/collections/${id}`);
  const schema = url ? { "@context": "https://schema.org", "@type": "CollectionPage", name: collection.name, description: collection.description || undefined, url, mainEntity: { "@type": "ItemList", itemListElement: collection.artworks.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.title, url: absoluteUrl(`/artworks/${item.id}`) })) } } : null;
  return <main className="market-page market-detail-page">{schema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />}<Navbar /><div className="content-width market-main">
    <Link className="text-link" href="/collections?tab=collections">← Tất cả bộ sưu tập</Link>
    <header className="market-heading"><span className="section-index">KRYPT / COLLECTIONS</span><h1>{collection.name}</h1><p>{collection.description || "Bộ sưu tập nghệ thuật số trên KRYPT."}</p><p className="market-detail-creator">Tác giả: {collection.owner?.username || collection.owner?.walletAddress || "Nghệ sĩ KRYPT"} · {collection.artworks.length} tác phẩm</p></header>
    {collection.artworks.length ? <div className="market-cards">{collection.artworks.map(artwork => <MarketplaceArtworkCard key={artwork.id} artwork={{ ...artwork, collection: { name: collection.name } }} view="grid" />)}</div> : <div className="market-state"><h2>Chưa có tác phẩm</h2><p>Bộ sưu tập này chưa có tác phẩm được đăng.</p></div>}
  </div></main>;
}
