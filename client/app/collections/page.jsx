import { Suspense } from "react";
import CollectionsMarketplace from "../../src/components/CollectionsMarketplace";

export const metadata = { title: "Khám phá bộ sưu tập" };

export default function CollectionsPage() {
  return <Suspense fallback={<main className="market-page"><div className="content-width market-skeleton-title" /></main>}><CollectionsMarketplace /></Suspense>;
}
