import Link from "next/link";
import Image from "next/image";
import logo from "../../src/assets/logo.png";
export const metadata = { robots: { index: false, follow: false } };

export default function ProfileLayout({ children }) {
  return <div className="profile-page">
    <header className="profile-topbar content-width"><Link href="/" aria-label="KRYPT — Trang chủ"><Image src={logo} alt="KRYPT" width={150} priority /></Link><nav><Link href="/collections">Khám phá</Link><Link href="/profile">Của tôi</Link></nav></header>
    <div className="content-width profile-content">{children}</div>
  </div>;
}
