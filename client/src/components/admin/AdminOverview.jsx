"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Image, Tags, Folders, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const sections = [["artworks", "Tác phẩm", "Biên tập, phân loại và lưu trữ tác phẩm.", Image], ["categories", "Danh mục", "Tổ chức nội dung theo chủ đề.", Tags], ["collections", "Bộ sưu tập", "Quản lý các tuyển tập trong marketplace.", Folders], ["users", "Tài khoản", "Quản lý hồ sơ, quyền và trạng thái truy cập.", Users]];
export default function AdminOverview() {
  const { getAccessToken } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    getAccessToken().then(token => api("/admin/overview", { token })).then(result => { if (active) setData(result.counts); }).catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [getAccessToken, retry]);
  return <div className="space-y-8">
    <div className="space-y-2"><p className="text-xs font-medium uppercase tracking-[.2em] text-indigo-400">Bảng điều khiển</p><h1 className="text-3xl font-semibold tracking-tight">Tổng quan quản trị</h1><p className="text-sm text-muted-foreground">Một nơi để quản lý nội dung và thành viên ArtMarket.</p></div>
    {error && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-red-900 bg-red-950/30 p-4 text-sm text-red-200">{error}<Button variant="outline" onClick={() => setRetry(value => value + 1)}>Thử lại</Button></div>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{sections.map(([key, label, description, Icon]) => <Card key={key} className="border-border"><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle><Icon className="h-5 w-5 text-indigo-400" /></CardHeader><CardContent><p className="text-4xl font-semibold tracking-tight">{data?.[key] ?? "—"}</p><p className="mt-2 text-xs text-muted-foreground">{key === "users" ? `${data?.disabledUsers ?? "—"} tài khoản bị khóa` : key === "artworks" ? `${data?.archivedArtworks ?? "—"} tác phẩm đã lưu trữ` : "Đang được quản lý"}</p></CardContent></Card>)}</div>
    <div className="space-y-4"><h2 className="text-lg font-semibold">Quản lý nhanh</h2><div className="grid gap-4 md:grid-cols-2">{sections.map(([key, label, description, Icon]) => <Link key={key} href={`/admin/${key}`} className="group flex items-center gap-4 rounded-xl border border-border bg-card p-5 transition-colors hover:border-indigo-500/60"><span className="rounded-lg bg-secondary p-3 text-indigo-400"><Icon className="h-5 w-5" /></span><div className="flex-1"><h3 className="text-base font-medium">{label}</h3><p className="mt-1 text-sm text-muted-foreground">{description}</p></div><ArrowUpRight className="h-5 w-5 text-muted-foreground group-hover:text-indigo-400" /></Link>)}</div></div>
    <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-5 text-sm leading-relaxed text-muted-foreground"><p className="mb-2 font-medium text-foreground">Nội dung hiển thị và tài sản NFT</p>Lưu trữ sẽ ẩn tác phẩm khỏi các trang công khai. NFT, quyền sở hữu và lịch sử giao dịch vẫn được giữ nguyên. Khóa tài khoản sẽ kết thúc các phiên truy cập ArtMarket của thành viên đó.</div>
  </div>;
}
