import React from "react";
import { FiArrowUpRight } from "react-icons/fi";
import logo from "../assets/logo.png";
import { shortenAddress } from "../utils/shortenAddress";

export const Navbar = ({ currentAccount, balance, onConnect, onNavigate }) => (
  <header className="site-header content-width">
    <a href="#" className="brand" aria-label="Krypt — Trang chủ">
      <img src={logo} alt="Krypt" className="brand-logo" />
    </a>
    <nav aria-label="Điều hướng chính">
      <button type="button" onClick={() => onNavigate("market")}>
        Khám phá
      </button>
      <button type="button" onClick={() => onNavigate("mine")}>
        Của tôi
      </button>
    </nav>
    {!currentAccount ? (
      <button type="button" onClick={onConnect} className="button primary wallet-button">
        Kết nối ví <FiArrowUpRight />
      </button>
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
