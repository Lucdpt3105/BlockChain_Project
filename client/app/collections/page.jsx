import { Suspense } from "react";
import CollectionsMarketplace from "../../src/components/CollectionsMarketplace";
import { getApiData } from "../lib/server-api";
import { absoluteUrl, jsonLd } from "../lib/seo";

export const metadata = { title: "Khám phá NFT", description: "Khám phá tác phẩm và bộ sưu tập NFT trên KRYPT.", ...(absoluteUrl("/collections") ? { alternates: { canonical: absoluteUrl("/collections") }, openGraph: { title: "Khám phá NFT | KRYPT", description: "Khám phá tác phẩm và bộ sưu tập NFT trên KRYPT.", url: absoluteUrl("/collections"), images: [{ url: absoluteUrl("/opengraph-image") }] } } : {}) };

export default async function CollectionsPage({ searchParams }) {
  const query = await searchParams;
  const isCollections = query?.tab === "collections";
  const data = await getApiData(isCollections ? "/collections?limit=12&nftOnly=1" : "/artworks/marketplace?limit=12&nftOnly=1");
  const items = isCollections ? data?.collections || [] : data?.artworks || [];
  const url = absoluteUrl("/collections");
  const schema = url ? { "@context": "https://schema.org", "@type": "CollectionPage", name: "Khám phá NFT KRYPT", url, mainEntity: { "@type": "ItemList", itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name || item.title, url: absoluteUrl(isCollections ? `/collections/${item.id}` : `/artworks/${item.id}`) })) } } : null;
  return <>{schema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />}<Suspense fallback={<main className="market-page"><div className="content-width market-skeleton-title" /></main>}><CollectionsMarketplace /></Suspense></>;
}
