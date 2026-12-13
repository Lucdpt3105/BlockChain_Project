import { Suspense } from "react";
import CollectionsMarketplace from "../../src/components/CollectionsMarketplace";
import { getApiData } from "../lib/server-api";
import { absoluteUrl, jsonLd } from "../lib/seo";
import { redirect } from "next/navigation";

export const metadata = { title: "Khám phá bộ sưu tập", description: "Khám phá các bộ sưu tập NFT trên KRYPT.", ...(absoluteUrl("/collections") ? { alternates: { canonical: absoluteUrl("/collections") }, openGraph: { title: "Bộ sưu tập NFT | KRYPT", description: "Khám phá các bộ sưu tập NFT trên KRYPT.", url: absoluteUrl("/collections"), images: [{ url: absoluteUrl("/opengraph-image") }] } } : {}) };

export default async function CollectionsPage({ searchParams }) {
  const query = await searchParams;
  if (query?.tab && query.tab !== "collections") {
    const preserved = new URLSearchParams();
    for (const key of ["search", "category", "sort", "page", "status", "minPrice", "maxPrice"]) if (typeof query[key] === "string") preserved.set(key, query[key].slice(0, 100));
    redirect(`/${preserved.size ? `?${preserved}` : ""}#explore`);
  }
  const data = await getApiData("/collections?limit=12");
  const url = absoluteUrl("/collections");
  const schema = url ? { "@context": "https://schema.org", "@type": "CollectionPage", name: "Bộ sưu tập NFT KRYPT", url, mainEntity: { "@type": "ItemList", itemListElement: (data?.collections || []).map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, url: absoluteUrl(`/collections/${item.id}`) })) } } : null;
  return <>{schema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />}<Suspense fallback={<main className="market-page"><div className="content-width market-skeleton-title" /></main>}><CollectionsMarketplace initialData={data} /></Suspense></>;
}
