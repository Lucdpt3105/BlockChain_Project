import Providers from "./providers";
import "../src/index.css";

export const metadata = {
  title: {
    default: "ArtMarket — Nghệ thuật trên blockchain",
    template: "%s | ArtMarket",
  },
  description: "Khám phá, sưu tầm và giao dịch tác phẩm NFT trên ArtMarket.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
