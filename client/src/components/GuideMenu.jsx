"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { BookOpen, ChevronDown, Send } from "lucide-react";
import EthTransferDialog from "./EthTransferDialog";

export default function GuideMenu({ onBalanceChange }) {
  const pathname = usePathname();
  const menu = useRef(null);
  const [transferOpen, setTransferOpen] = useState(false);
  useEffect(() => { if (menu.current) menu.current.open = false; }, [pathname]);
  useEffect(() => {
    const closeOutside = event => { if (menu.current && !menu.current.contains(event.target)) menu.current.open = false; };
    const escape = event => { if (event.key === "Escape" && menu.current?.open) { menu.current.open = false; menu.current.querySelector("summary")?.focus(); } };
    document.addEventListener("pointerdown", closeOutside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", escape); };
  }, []);
  return <>
    <details className="guide-menu" ref={menu}>
      <summary aria-label="Hướng dẫn" title="Hướng dẫn" aria-current={pathname === "/how-it-works" ? "page" : undefined}><BookOpen size={18} aria-hidden="true" /><span className="nav-label">Hướng dẫn</span><ChevronDown size={12} className="guide-chevron" aria-hidden="true" /></summary>
      <div className="guide-dropdown">
        <Link href="/how-it-works" onClick={() => { menu.current.open = false; }}><BookOpen size={17} /><span>Hướng dẫn sử dụng</span></Link>
        <button type="button" onClick={() => { menu.current.open = false; setTransferOpen(true); }}><Send size={17} /><span>Chuyển ETH <small>Mạng thử nghiệm Sepolia</small></span></button>
      </div>
    </details>
    <EthTransferDialog open={transferOpen} onOpenChange={setTransferOpen} onBalanceChange={onBalanceChange} onCloseAutoFocus={event => { event.preventDefault(); menu.current?.querySelector("summary")?.focus(); }} />
  </>;
}
