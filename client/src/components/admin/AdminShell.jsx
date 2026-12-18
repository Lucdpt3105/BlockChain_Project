"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowLeft, LayoutDashboard, Image as ImageIcon, Tags, Folders, Users, ShieldCheck } from "lucide-react";
import logo from "@/assets/logo.png";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const navigation = [["/admin/moderation", "Kiểm duyệt ảnh", ShieldCheck], ["/admin", "Tổng quan", LayoutDashboard], ["/admin/artworks", "Tác phẩm", ImageIcon], ["/admin/categories", "Danh mục", Tags], ["/admin/collections", "Bộ sưu tập", Folders], ["/admin/users", "Tài khoản", Users]];

export default function AdminShell({ children }) {
  const pathname = usePathname();
  const { user, status, getAccessToken } = useAuth();
  const [gate, setGate] = useState({ loading: true, error: "" });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (status !== "authenticated" || user?.role !== "ADMIN") return;
    let active = true;
    setGate({ loading: true, error: "" });
    getAccessToken().then(token => api("/admin/overview", { token })).then(() => { if (active) setGate({ loading: false, error: "" }); })
      .catch(error => { if (active) setGate({ loading: false, error: error.message }); });
    return () => { active = false; };
  }, [status, user?.id, user?.role, getAccessToken, retry]);

  let message = "";
  if (status === "loading") message = "Đang kiểm tra phiên đăng nhập…";
  else if (!user) message = "Đăng nhập bằng tài khoản quản trị để tiếp tục.";
  else if (user.role !== "ADMIN") message = "Tài khoản của bạn không có quyền quản trị.";
  else if (gate.loading) message = "Đang kiểm tra quyền quản trị…";
  else if (gate.error) message = gate.error;

  return <div className="admin-theme min-h-screen bg-background text-foreground [&_h1]:m-0 [&_h2]:m-0 [&_h3]:m-0 [&_label]:m-0">
    {message ? <main className="mx-auto flex min-h-screen max-w-lg flex-col items-start justify-center gap-5 px-6">
      <Image src={logo} alt="KRYPT" className="admin-brand-logo" priority />
      <ShieldCheck className="h-9 w-9 text-indigo-400" /><h1 className="text-2xl font-semibold">Khu vực quản trị</h1><p role="status" className="text-muted-foreground">{message}</p>
      <div className="flex flex-wrap gap-3"><Button asChild variant="outline"><Link href="/">Về trang chủ</Link></Button>{status !== "loading" && <Button asChild><Link href={`/login?next=${encodeURIComponent(pathname)}`}>Đăng nhập</Link></Button>}{gate.error && <Button variant="secondary" onClick={() => setRetry(value => value + 1)}>Thử lại</Button>}</div>
    </main> : <div className="mx-auto grid min-h-screen max-w-[1800px] lg:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="border-b border-border bg-card p-4 lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r lg:p-6">
        <Link href="/admin" className="mb-5 flex items-center gap-3" aria-label="KRYPT Admin — Tổng quan"><Image src={logo} alt="KRYPT" className="admin-brand-logo" priority /><span className="text-xs font-semibold tracking-widest text-muted-foreground">ADMIN</span></Link>
        <p className="mb-3 hidden text-xs font-medium uppercase tracking-widest text-muted-foreground lg:block">Không gian quản trị</p>
        <nav aria-label="Điều hướng quản trị" className="flex flex-wrap gap-1 lg:flex-col">{navigation.map(([href, label, Icon]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-accent", pathname === href ? "bg-indigo-500/15 font-medium text-indigo-300" : "text-muted-foreground")}><Icon className="h-4 w-4" />{label}</Link>)}</nav>
        <Button asChild variant="ghost" className="mt-5 text-muted-foreground lg:absolute lg:bottom-6"><Link href="/collections"><ArrowLeft />Về marketplace</Link></Button>
      </aside>
      <div className="min-w-0"><header className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-8"><span className="text-sm text-muted-foreground">Quản trị nội dung & tài khoản</span><span className="max-w-[45%] truncate text-sm font-medium">{user.username || "Quản trị viên"}</span></header><main className="p-5 sm:p-8 lg:p-10">{children}</main></div>
    </div>}
  </div>;
}
