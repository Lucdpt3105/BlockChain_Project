"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../context/AuthContext";
import { api } from "../utils/api";

export default function MyArtworkList() {
  const { user, status, getAccessToken } = useAuth();
  const [artworks, setArtworks] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    getAccessToken().then(token => api("/artworks/mine", { token })).then(data => { if (active) setArtworks(data.artworks || []); })
      .catch(cause => { if (active) setError(cause.message || "Không tải được NFT."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, getAccessToken]);
  if (status === "loading") return <p className="page-state">Đang tải tài khoản…</p>;
  if (!user) return <p className="page-state">Hãy <Link href="/login?next=%2Fdashboard%2Fcollection">đăng nhập</Link> để xem NFT của bạn.</p>;
  if (loading) return <p className="page-state">Đang tải NFT…</p>;
  if (error) return <p className="page-state" role="alert">{error}</p>;
  return artworks.length ? <div className="simple-artwork-list">{artworks.map(item => <Link href={`/artworks/${item.id}`} key={item.id}><span>{item.title}</span><span>{item.status}</span></Link>)}</div> : <p className="page-state">Bạn chưa có tác phẩm nào.</p>;
}
