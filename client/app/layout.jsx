import Providers from "./providers";
import "../src/index.css";
import "../src/interior-evolution.css";
import { siteUrl } from "./lib/seo";
import { SiteHeader } from "../src/components/SiteHeader";
import { Footer } from "../src/components/Footer";
import "../src/site-chrome.css";
import "../src/eth-transfer.css";
import "../src/collections.css";

export const metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: {
    default: "KRYPT — Nghệ thuật số trên blockchain",
    template: "%s | KRYPT",
  },
  description: "Khám phá, sưu tầm và giao dịch tác phẩm NFT trên KRYPT.",
  applicationName: "KRYPT",
  authors: [{ name: "KRYPT" }],
  openGraph: { type: "website", siteName: "KRYPT", title: "KRYPT — Nghệ thuật số trên blockchain", description: "Khám phá và sưu tầm tác phẩm NFT trên KRYPT.", ...(siteUrl ? { images: [{ url: "/opengraph-image" }] } : {}) },
  twitter: { card: "summary_large_image", title: "KRYPT — Nghệ thuật số trên blockchain" },
  robots: { index: Boolean(siteUrl), follow: Boolean(siteUrl) },
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <body>
        <Providers><SiteHeader /><div className="site-content">{children}</div><Footer /></Providers>
      </body>
    </html>
  );
}
