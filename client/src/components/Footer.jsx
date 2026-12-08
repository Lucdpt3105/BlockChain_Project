import React from "react";
import logo from "../assets/logo.png";

export const Footer = () => (
  <footer className="site-footer content-width">
    <a className="brand" href="#" aria-label="Krypt — Trang chủ">
      <img src={logo} alt="Krypt" className="brand-logo footer-logo" />
    </a>
    <span>Nghệ thuật, thuộc về bạn.</span>
    <span>Hardhat Local · 31337</span>
  </footer>
);
