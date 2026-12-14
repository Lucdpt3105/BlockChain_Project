import Link from "next/link";
import Image from "next/image";
import logo from "../assets/logo.png";
import { SiEthereum } from "react-icons/si";

export default function AuthShell({ variant = "login", children }) {
  const register = variant === "register";
  return <div className="auth-page">
    <header className="auth-topbar">
      <Link href="/" className="auth-brand" aria-label="KRYPT — Trang chủ"><Image src={logo} alt="KRYPT" priority /></Link>
      <Link href="/" className="auth-back">← Về trang chủ</Link>
    </header>
    <main className="auth-main">
      <aside className="auth-art-panel" aria-hidden="true">
        <div className={`auth-artwork ${register ? "is-register" : "is-login"}`}>
          <div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" />
          {register && <><div className="auth-card auth-card-back" /><div className="auth-card auth-card-mid" /></>}
          <div className="auth-card auth-card-front"><span className="auth-card-icon"><SiEthereum /></span><span className="auth-card-note">KRYPT / 001<br />NGHỆ THUẬT SỐ</span></div>
        </div>
        <div className="auth-art-copy">
          <span>{register ? "02 / BẮT ĐẦU HÀNH TRÌNH" : "01 / KHÔNG GIAN NGHỆ THUẬT SỐ"}</span>
          <h2>{register ? "Sáng tạo. Sở hữu. Khác biệt." : "Nghệ thuật không giới hạn."}</h2>
          <p>{register ? "Bắt đầu xây dựng bộ sưu tập nghệ thuật kỹ thuật số của riêng bạn." : "Khám phá một thế giới nơi sáng tạo và quyền sở hữu được kết nối bởi Blockchain."}</p>
          <small>ART · OWNERSHIP · BLOCKCHAIN</small>
        </div>
      </aside>
      <section className="auth-form-panel">{children}</section>
    </main>
    <footer className="auth-footer"><span>© KRYPT Marketplace</span><span>Bảo mật và Quyền riêng tư</span></footer>
  </div>;
}
