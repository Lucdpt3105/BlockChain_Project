import React from "react";
import Link from "next/link";
import Image from "next/image";
import { FiArrowUpRight } from "react-icons/fi";
import logo from "../assets/logo.png";
import { shortenAddress } from "../utils/shortenAddress";

export const Navbar = ({ currentAccount, balance, onConnect, onNavigate }) => (
  <header className="site-header content-width">
    <Link href="/" className="brand" aria-label="ArtMarket — Trang chủ">
      <Image src={logo} alt="ArtMarket" className="brand-logo" priority />
    </Link>
    <nav aria-label="Điều hướng chính">
      <button type="button" onClick={() => onNavigate("market")}>
        Khám phá
      </button>
      <button type="button" onClick={() => onNavigate("mine")}>
        Của tôi
      </button>
      <Link href="/gallery">Bộ sưu tập</Link>
      <Link href="/collections">Tuyển tập</Link>
      <Link href="/how-it-works">Hướng dẫn</Link>
    </nav>
    {!currentAccount ? (
      <div className="wallet-status">
        <Link href="/login" className="button secondary">Đăng nhập</Link>
        <Link href="/register" className="button primary wallet-button">Đăng ký <FiArrowUpRight /></Link>
      </div>
    ) : (
      <div className="wallet-status">
        {balance && <span className="wallet-balance">{balance} ETH</span>}
        <button
          type="button"
          onClick={onConnect}
          title="Đổi hoặc kết nối lại ví MetaMask"
          className="connected-wallet"
        >
          {shortenAddress(currentAccount)}
        </button>
      </div>
    )}
  </header>
);
