import Link from "next/link";

export default function NotFound() {
  return (
    <main className="content-width page-state">
      <h1>Không tìm thấy nội dung</h1>
      <p>Tác phẩm hoặc trang này không tồn tại.</p>
      <Link className="button primary" href="/">Về trang chủ</Link>
    </main>
  );
}
