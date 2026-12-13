"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FiChevronDown, FiUser } from "react-icons/fi";
import logo from "../assets/logo.png";
import { useAuth } from "../context/AuthContext";
import { shortenAddress } from "../utils/shortenAddress";

export const Navbar = ({ currentAccount, balance, isCorrectNetwork, onNavigate }) => {
  const router = useRouter();
  const pathname = usePathname();
  const [exploreActive, setExploreActive] = useState(false);
  useEffect(() => {
    if (pathname !== "/") { setExploreActive(false); return; }
    const target = document.getElementById("explore");
    if (!target) return;
    const observer = new IntersectionObserver(entries => setExploreActive(entries[0].isIntersecting), { rootMargin: "-15% 0px -70% 0px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [pathname]);
  const { user, status, signOut } = useAuth();
  const walletMatches = user?.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase();

  return <header className="site-header content-width">
    <Link href="/" className="brand" aria-label="KRYPT — Trang chủ"><Image src={logo} alt="KRYPT" className="brand-logo" priority /></Link>
    <nav aria-label="Điều hướng chính">
      <Link href="/" aria-current={pathname === "/" && !exploreActive ? "page" : undefined}>Trang chủ</Link>
      <Link href="/#explore" aria-current={pathname === "/" && exploreActive ? "page" : undefined} onClick={event => { if (pathname === "/" && onNavigate) { event.preventDefault(); onNavigate("market"); } }}>Khám phá</Link>
      <Link aria-current={pathname?.startsWith("/dashboard") ? "page" : undefined} href={user ? "/dashboard/collection" : "/login?next=%2Fdashboard%2Fcollection"}>Của tôi</Link>
      <Link aria-current={pathname?.startsWith("/collections") ? "page" : undefined} href="/collections?tab=collections">Bộ sưu tập</Link>
      <Link href="/collections?tab=collections">Tuyển tập</Link>
      <Link href="/how-it-works">Hướng dẫn</Link>
    </nav>
    <div className="account-bar">
      {walletMatches && isCorrectNetwork && balance && <span className="wallet-balance">{balance} ETH</span>}
      {status === "loading" ? <span className="account-loading" aria-label="Đang tải tài khoản" /> : <details className="account-menu">
        <summary className="account-trigger"><span className="account-avatar">{user?.username?.charAt(0).toUpperCase() || <FiUser />}</span><span>{user?.username || "Tài khoản"}</span><FiChevronDown /></summary>
        <div className="account-dropdown">
          {user ? <>
            <div className="account-dropdown-title">{user.username || "Thành viên KRYPT"}{user.walletAddress && <small>{shortenAddress(user.walletAddress)}</small>}</div>
            <Link href="/profile">Hồ sơ cá nhân</Link>
            {!user.walletAddress && <Link href="/profile/wallet">Liên kết ví MetaMask</Link>}
            <Link href="/dashboard/collection">NFT của tôi</Link>
            <Link href="/profile/collections">Bộ sưu tập của tôi</Link>
            <Link href="/profile/security">Cài đặt tài khoản</Link>
            <button type="button" onClick={async () => { await signOut(); router.push("/"); }}>Đăng xuất</button>
          </> : <><Link href="/login">Đăng nhập</Link><Link href="/register">Tạo tài khoản</Link></>}
        </div>
      </details>}
    </div>
  </header>;
};
