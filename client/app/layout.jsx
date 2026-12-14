import Providers from "./providers";
import "../src/index.css";
import { Poppins } from "next/font/google";

const poppins = Poppins({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-poppins" });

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
      <body className={poppins.variable}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
