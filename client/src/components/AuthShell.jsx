import Link from "next/link";
import Image from "next/image";
import logo from "../assets/logo.png";

export default function AuthShell({ variant = "login", children }) {
  const register = variant === "register";
  return <div className="auth-page">
    <header className="auth-topbar">
      <Link href="/" className="auth-brand" aria-label="KRYPT — Trang chủ"><Image src={logo} alt="KRYPT" priority /></Link>
      <Link href="/" className="auth-back">← Về trang chủ</Link>
    </header>
    <main className="auth-main">
      <aside className="auth-art-panel" aria-hidden="true">
        <Image className="auth-background" src="/loginregister.jpg" alt="" fill priority sizes="(max-width: 760px) 0px, 50vw" />
      </aside>
      <section className="auth-form-panel">{children}</section>
    </main>
    <footer className="auth-footer"><span>© KRYPT Marketplace</span><span>Bảo mật và Quyền riêng tư</span></footer>
  </div>;
}
