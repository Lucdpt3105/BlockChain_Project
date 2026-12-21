"use client";

import { usePathname } from "next/navigation";
import { Navbar } from "./Navbar";

export function SiteHeader() {
  const pathname = usePathname();
  if (pathname === "/admin" || pathname?.startsWith("/admin/")) return null;
  return <Navbar />;
}
