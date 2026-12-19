"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../context/AuthContext";
import { api } from "../utils/api";
import { MarketplaceArtworkCard } from "./MarketplaceCards";

export default function LikedArtworks(props) {
  const { user, status, getAccessToken } = useAuth();
  if (status === "loading") return <p className="market-state" role="status">Đang tải tài khoản…</p>;
  if (!user) return <div className="market-state"><h2>Lưu lại tác phẩm bạn yêu thích</h2><p>Đăng nhập để xem những tác phẩm bạn đã thả tim.</p><Link className="button primary" href="/login?next=%2Fcollections%3Ftab%3Dliked">Đăng nhập</Link></div>;
  return <LikedList key={`${user.id}:${props.search}:${props.page}`} {...props} getAccessToken={getAccessToken} />;
}

function LikedList({ search, page, view, update, getAccessToken }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError(""); setData(null);
    getAccessToken().then(token => {
      if (controller.signal.aborted) return;
      return api(`/social/me/likes?${new URLSearchParams({ page: String(page), search })}`, { token, signal: controller.signal, cache: "no-store" });
    }).then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [page, search, retry, getAccessToken]);
  if (error) return <div className="market-state" role="alert"><p>{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Thử lại</button></div>;
  if (!data) return <div className="market-state" role="status">Đang tải tác phẩm đã thích…</div>;
  return <section className="liked-results" aria-label="Tác phẩm đã thích">
    <div className="market-toolbar"><strong>{data.total} tác phẩm đã thích</strong><Link className="text-link" href="/gallery">Khám phá Gallery →</Link></div>
    {data.artworks.length ? <div className={`market-cards ${view === "list" ? "is-list" : ""}`}>{data.artworks.map(artwork => <MarketplaceArtworkCard key={artwork.id} artwork={artwork} view={view} />)}</div> : <div className="market-state"><h2>{search ? "Không tìm thấy tác phẩm" : "Bạn chưa thích tác phẩm nào"}</h2><p>{search ? "Hãy thử từ khóa khác." : "Bấm tim trên Gallery để lưu tác phẩm vào đây."}</p>{search && <button type="button" onClick={() => update({ search: null })}>Xóa tìm kiếm</button>}<Link className="button secondary" href="/gallery">Đến Gallery</Link></div>}
    {data.total > 0 && <nav className="market-pagination" aria-label="Phân trang tác phẩm đã thích"><button type="button" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>← Trước</button><span>Trang {page} / {data.pages}</span><button type="button" disabled={page >= data.pages} onClick={() => update({ page: page + 1 })}>Sau →</button></nav>}
  </section>;
}
