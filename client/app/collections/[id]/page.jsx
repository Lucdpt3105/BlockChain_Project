import Link from "next/link";
import { notFound } from "next/navigation";
import { getApiData } from "../../lib/server-api";
import { MarketplaceArtworkCard } from "../../../src/components/MarketplaceCards";

export const dynamic = "force-dynamic";

async function getCollection(id) {
  const data = await getApiData(`/collections/${encodeURIComponent(id)}`);
  return data?.collection || null;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const collection = await getCollection(id);
  return { title: collection?.name || "Bộ sưu tập" };
}

export default async function CollectionDetailPage({ params }) {
  const { id } = await params;
  const collection = await getCollection(id);
  if (!collection) notFound();
  return <main className="market-page market-detail-page"><div className="content-width market-main">
    <Link className="text-link" href="/collections?tab=collections">← Tất cả bộ sưu tập</Link>
    <header className="market-heading"><span className="section-index">KRYPT / COLLECTIONS</span><h1>{collection.name}</h1><p>{collection.description || "Bộ sưu tập nghệ thuật số trên KRYPT."}</p><p className="market-detail-creator">Tác giả: {collection.owner?.username || collection.owner?.walletAddress || "Nghệ sĩ KRYPT"} · {collection.artworks.length} tác phẩm</p></header>
    {collection.artworks.length ? <div className="market-cards">{collection.artworks.map(artwork => <MarketplaceArtworkCard key={artwork.id} artwork={{ ...artwork, collection: { name: collection.name } }} view="grid" />)}</div> : <div className="market-state"><h2>Chưa có tác phẩm</h2><p>Bộ sưu tập này chưa có tác phẩm được đăng.</p></div>}
  </div></main>;
}
