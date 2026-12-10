import Link from "next/link";

export const metadata = { title: "Không gian của tôi" };

export default function DashboardPage() {
  return (
    <main className="content-width editorial-page">
      <p className="section-index">KHÔNG GIAN CỦA BẠN</p>
      <h1>Quản lý bộ sưu tập</h1>
      <p className="page-intro">Kết nối ví trên trang chủ để xem tác phẩm đã mint và thực hiện giao dịch.</p>
      <Link className="button primary" href="/#collection">Mở marketplace</Link>
    </main>
  );
}
