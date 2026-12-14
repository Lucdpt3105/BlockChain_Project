import React from "react";
import Link from "next/link";
import Image from "next/image";
import logo from "../assets/logo.png";
import { configuredChainId, networkName } from "../utils/network";

export const Footer = () => (
  <footer className="site-footer content-width">
    <Link className="brand" href="/" aria-label="ArtMarket — Trang chủ">
      <Image src={logo} alt="ArtMarket" className="brand-logo footer-logo" />
    </Link>
    <span>Nghệ thuật, thuộc về bạn.</span>
    <span>{networkName} · {configuredChainId}</span>
  </footer>
);
