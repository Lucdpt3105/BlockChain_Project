import Link from "next/link";
import { absoluteUrl } from "../lib/seo";
import { Navbar } from "../../src/components/Navbar";

export const metadata = { title: "Cách KRYPT hoạt động", ...(absoluteUrl("/how-it-works") ? { alternates: { canonical: absoluteUrl("/how-it-works") } } : {}) };

export default function HowItWorksPage() {
  return <div className="guide-shell">
    <Navbar />
    <main className="content-width editorial-page">
      <p className="section-index">HƯỚNG DẪN</p>
      <h1>Cách ArtMarket hoạt động</h1>
      <div className="guide-steps">
        <article><span>01</span><h2>Kết nối ví</h2><p>Dùng MetaMask trên mạng Hardhat local để thử các thao tác. Chỉ dùng ETH thử nghiệm.</p></article>
        <article><span>02</span><h2>Tạo tác phẩm</h2><p>Tải ảnh và thông tin tác phẩm. Backend xử lý ảnh, lưu metadata và trả URI để mint NFT.</p></article>
        <article><span>03</span><h2>Niêm yết hoặc sưu tầm</h2><p>Chủ sở hữu có thể niêm yết, hủy niêm yết hoặc mua tác phẩm đang bán.</p></article>
      </div>
      <Link className="button primary" href="/create">Bắt đầu tạo tác phẩm</Link>
    </main>
  </div>;
}
