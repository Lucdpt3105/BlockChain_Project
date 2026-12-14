import Link from "next/link";
export const metadata = { robots: { index: false, follow: false } };

export default function DashboardLayout({ children }) {
  return (
    <section className="dashboard-layout">
      <nav className="dashboard-nav content-width" aria-label="Điều hướng cá nhân">
        <Link href="/">Trang chủ</Link>
        <Link href="/dashboard">Tổng quan</Link>
        <Link href="/dashboard/collection">Bộ sưu tập</Link>
        <Link href="/dashboard/profile">Hồ sơ</Link>
      </nav>
      {children}
    </section>
  );
}
