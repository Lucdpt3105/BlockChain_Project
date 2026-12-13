import Marketplace from "../src/App";
import { absoluteUrl, jsonLd } from "./lib/seo";

export const dynamic = "force-dynamic";
export const metadata = { title: { absolute: "KRYPT — Nghệ thuật số trên blockchain" }, description: "Khám phá và sưu tầm tác phẩm NFT trên KRYPT.", ...(absoluteUrl("/") ? { alternates: { canonical: absoluteUrl("/") } } : {}) };

export default async function HomePage() {
  const home = absoluteUrl("/");
  const graph = home ? [{ "@context": "https://schema.org", "@type": "Organization", name: "KRYPT", url: home }, { "@context": "https://schema.org", "@type": "WebSite", name: "KRYPT", url: home }] : null;
  return <>{graph && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(graph) }} />}<Marketplace /></>;
}
