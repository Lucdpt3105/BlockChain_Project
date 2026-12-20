import Link from "next/link";
import { notFound } from "next/navigation";
import { getApiData } from "../../lib/server-api";
import CollectionDetail from "../../../src/components/CollectionDetail";
import { absoluteUrl, jsonLd } from "../../lib/seo";

export const dynamic = "force-dynamic";

async function getCollection(id) {
  const data = await getApiData(`/collections/${encodeURIComponent(id)}`);
  return data?.collection || null;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const collection = await getCollection(id);
  if (!collection) return { title: "Không tìm thấy bộ sưu tập", robots: { index: false } };
  const description = collection.description || `Bộ sưu tập ${collection.name} trên KRYPT.`;
  const url = absoluteUrl(`/collections/${id}`);
  return { title: collection.name, description, ...(url ? { alternates: { canonical: url }, openGraph: { title: `${collection.name} | KRYPT`, description, url, images: [{ url: absoluteUrl("/opengraph-image") }] } } : {}) };
}

export default async function CollectionDetailPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const collection = await getCollection(id);
  if (!collection) notFound();
  const url = absoluteUrl(`/collections/${id}`);
  const schema = url ? { "@context": "https://schema.org", "@type": "CollectionPage", name: collection.name, description: collection.description || undefined, url, mainEntity: { "@type": "ItemList", itemListElement: collection.artworks.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.title, url: absoluteUrl(`/artworks/${item.id}`) })) } } : null;
  return <main className="market-page market-detail-page">{schema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />}<div className="content-width market-main">
    <Link className="text-link" href="/collections?tab=collections">← Tất cả bộ sưu tập</Link>
    <CollectionDetail collection={collection} initialFilter={query?.status === "listed" ? "listed" : query?.nftOnly === "1" ? "minted" : "all"} />
  </div></main>;
}
