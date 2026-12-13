import Link from "next/link";
import { absoluteUrl } from "../lib/seo";

export const revalidate = 3600;
export const metadata = { title: "Về dự án", ...(absoluteUrl("/about") ? { alternates: { canonical: absoluteUrl("/about") } } : {}) };

export default function AboutPage() {
  return (
    <main className="content-width editorial-page">
      <p className="section-index">VỀ ART MARKET</p>
      <h1>Nơi tác phẩm sáng tạo được lưu dấu trên blockchain.</h1>
      <p className="page-intro">ArtMarket là sàn thử nghiệm cho nghệ sĩ giới thiệu tác phẩm, tạo NFT và kết nối với người sưu tầm. Ảnh và metadata được lưu riêng; quyền sở hữu NFT được ghi trên blockchain.</p>
      <Link className="button secondary" href="/how-it-works">Tìm hiểu cách hoạt động</Link>
    </main>
  );
}
