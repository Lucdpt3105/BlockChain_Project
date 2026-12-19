"use client";

import Link from "next/link";
import Image from "next/image";
import { Suspense, useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Compass, Frame, Layers, Plus, User } from "lucide-react";
import logo from "../assets/logo.png";
import { useAuth } from "../context/AuthContext";
import { shortenAddress } from "../utils/shortenAddress";
import { useMarketplace, useWalletBalance } from "../hooks";
import { assetUrl } from "../utils/api";
import { primaryNavSection } from "../utils/navigation";
import GuideMenu from "./GuideMenu";

function NavigationLinks({ user, active }) {
  const links = [["explore", "/collections", "Khám phá", Compass], ["mine", user ? "/dashboard/collection" : "/login?next=%2Fdashboard%2Fcollection", "Của tôi", User], ["collections", "/collections?tab=collections", "Bộ sưu tập", Layers], ["gallery", "/gallery", "Trưng bày", Frame]];
  return links.map(([id, href, label, Icon]) => <Link key={id} href={href} aria-label={label} title={label} aria-current={active === id ? "page" : undefined}><Icon size={18} aria-hidden="true" /><span className="nav-label">{label}</span></Link>);
}

function QueryNavigation({ user, pathname }) {
  const params = useSearchParams();
  return <NavigationLinks user={user} active={primaryNavSection(pathname, params.get("tab"))} />;
}

export const Navbar = () => {
  const router = useRouter();
  const pathname = usePathname();
  const accountMenu = useRef(null);
  useEffect(() => { if (accountMenu.current) accountMenu.current.open = false; }, [pathname]);
  const { currentAccount, chainId, isCorrectNetwork, artworks } = useMarketplace();
  const { balance, refreshBalance } = useWalletBalance(currentAccount, chainId, artworks);
  const { user, status, signOut } = useAuth();
  const walletMatches = user?.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase();

  return <header className="site-header"><div className="header-inner content-width">
    <Link href="/" className="brand" aria-label="KRYPT — Trang chủ"><Image src={logo} alt="KRYPT" className="brand-logo" priority /></Link>
    <nav aria-label="Điều hướng chính">
      <Suspense fallback={<NavigationLinks user={user} active={pathname === "/collections" ? null : primaryNavSection(pathname)} />}><QueryNavigation user={user} pathname={pathname} /></Suspense>
      <GuideMenu onBalanceChange={refreshBalance} />
    </nav>
    <div className="account-bar">
      <Link className="header-create" href="/create" aria-label="Đăng tác phẩm" title="Đăng tác phẩm"><Plus size={18} aria-hidden="true" /><span className="nav-label">Đăng tác phẩm</span></Link>
      {walletMatches && isCorrectNetwork && balance && <span className="wallet-balance">{balance} ETH</span>}
      {status === "loading" ? <span className="account-loading" aria-label="Đang tải tài khoản" /> : <details ref={accountMenu} className="account-menu">
        <summary className="account-trigger" aria-label="Menu tài khoản"><span className="account-avatar">{user?.avatarUrl ? <img src={assetUrl(user.avatarUrl)} alt="" /> : user?.username?.charAt(0).toUpperCase() || <User size={18} />}</span><span className="account-name">{user?.username || "Tài khoản"}</span><ChevronDown size={14} /></summary>
        <div className="account-dropdown">
          {user ? <>
            <div className="account-dropdown-title">{user.username || "Thành viên KRYPT"}{user.walletAddress && <small>{shortenAddress(user.walletAddress)}</small>}</div>
            <Link href="/profile">Hồ sơ cá nhân</Link>
            {user.role === "ADMIN" && <Link href="/admin">Quản trị nội dung</Link>}
            {!user.walletAddress && <Link href="/profile/wallet">Liên kết ví MetaMask</Link>}
            <Link href="/dashboard/collection">NFT của tôi</Link>
            <Link href="/profile/collections">Bộ sưu tập của tôi</Link>
            <Link href="/profile/security">Cài đặt tài khoản</Link>
            <button type="button" onClick={async () => { await signOut(); router.push("/"); }}>Đăng xuất</button>
          </> : <><Link href="/login">Đăng nhập</Link><Link href="/register">Tạo tài khoản</Link></>}
        </div>
      </details>}
    </div>
  </div></header>;
};
