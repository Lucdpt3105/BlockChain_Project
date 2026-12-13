"use client";

import { useEffect, useState } from "react";
import { MarketplaceArtworkCard, MarketplaceCollectionCard } from "./MarketplaceCards";
import { api } from "../utils/api";

const defaults = { search: "", category: "", collection: "", minPrice: "", maxPrice: "", newOnly: "", sort: "newest", status: "all", page: 1, tab: "artworks" };
function fromUrl() {
  const params = new URLSearchParams(window.location.search);
  return { search: params.get("search") || "", category: params.get("category") || "", collection: params.get("collection") || "", minPrice: params.get("minPrice") || "", maxPrice: params.get("maxPrice") || "", newOnly: params.get("newOnly") || "", sort: params.get("sort") || "newest", status: params.get("status") || "all", page: Math.max(1, Number(params.get("page")) || 1), tab: params.get("tab") === "collections" ? "collections" : "artworks" };
}

export default function HomeExplore({ initialData }) {
  const [filters, setFilters] = useState(defaults);
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => { setFilters(fromUrl()); setReady(true); const pop = () => setFilters(fromUrl()); window.addEventListener("popstate", pop); return () => window.removeEventListener("popstate", pop); }, []);
  useEffect(() => { const timer = setTimeout(() => setDebouncedSearch(filters.search), 300); return () => clearTimeout(timer); }, [filters.search]);
  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams();
    params.set("page", String(filters.page)); params.set("limit", "12");
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (filters.tab === "artworks") { for (const key of ["category", "collection", "sort", "status", "minPrice", "maxPrice", "newOnly"]) if (filters[key]) params.set(key, filters[key]); }
    const controller = new AbortController();
    setLoading(true); setError("");
    api(filters.tab === "collections" ? `/collections?${params}` : `/artworks/marketplace?${params}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(() => { if (!controller.signal.aborted) setError("Không tải được tác phẩm. Hãy thử lại."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters.category, filters.collection, filters.sort, filters.status, filters.minPrice, filters.maxPrice, filters.newOnly, filters.page, filters.tab, debouncedSearch, ready]);
  function update(patch) {
    const next = { ...filters, ...patch, page: "page" in patch ? patch.page : 1 };
    setFilters(next);
    const params = new URLSearchParams();
    for (const key of ["search", "category", "collection", "sort", "status", "minPrice", "maxPrice", "newOnly", "tab", "page"]) if (next[key] && next[key] !== defaults[key]) params.set(key, String(next[key]));
    window.history.replaceState(null, "", `/${params.size ? `?${params}` : ""}#explore`);
  }
  const records = filters.tab === "collections" ? data?.collections || [] : data?.artworks || [];
  const pages = data?.pages || 1;
  return <section id="explore" className="home-explore" aria-labelledby="explore-title"><div className="collection-heading"><div><span className="section-index">KRYPT / KHÁM PHÁ</span><h2 id="explore-title">Khám phá nghệ thuật số</h2></div></div>
    <div className="home-explore-tabs"><button type="button" aria-pressed={filters.tab === "artworks"} onClick={() => update({ tab: "artworks" })}>Tác phẩm NFT</button><button type="button" aria-pressed={filters.tab === "collections"} onClick={() => update({ tab: "collections" })}>Bộ sưu tập</button></div>
    <div className="home-explore-controls"><label>Tìm kiếm<input value={filters.search} onChange={event => update({ search: event.target.value })} placeholder="Tên tác phẩm, nghệ sĩ..." /></label>{filters.tab === "artworks" && <><label>Danh mục<select value={filters.category} onChange={event => update({ category: event.target.value })}><option value="">Tất cả</option>{(data?.filters?.categories || []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Bộ sưu tập<select value={filters.collection} onChange={event => update({ collection: event.target.value })}><option value="">Tất cả</option>{(data?.filters?.collections || []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Trạng thái<select value={filters.status} onChange={event => update({ status: event.target.value })}><option value="all">Tất cả</option><option value="listed">Đang bán</option><option value="unlisted">Chưa niêm yết</option></select></label><label>Giá từ (ETH)<input type="number" min="0" step="0.001" value={filters.minPrice} onChange={event => update({ minPrice: event.target.value })} /></label><label>Giá đến (ETH)<input type="number" min="0" step="0.001" value={filters.maxPrice} onChange={event => update({ maxPrice: event.target.value })} /></label><label>Sắp xếp<select value={filters.sort} onChange={event => update({ sort: event.target.value })}><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option><option value="price_asc">Giá tăng dần</option><option value="price_desc">Giá giảm dần</option><option value="recent_sale">Giao dịch gần đây</option></select></label><label className="home-explore-new"><input type="checkbox" checked={filters.newOnly === "1"} onChange={event => update({ newOnly: event.target.checked ? "1" : "" })} />Mới phát hành</label></>}</div>
    {error && <p role="alert">{error}</p>}{loading && <p role="status">Đang tải tác phẩm…</p>}
    {records.length ? <div className="market-cards">{records.map(item => filters.tab === "collections" ? <MarketplaceCollectionCard key={item.id} collection={item} view="grid" /> : <MarketplaceArtworkCard key={item.id} artwork={item} view="grid" />)}</div> : !loading && <p className="market-state">Chưa có tác phẩm phù hợp.</p>}
    {pages > 1 && <nav className="home-explore-pages" aria-label="Trang khám phá"><button type="button" disabled={filters.page <= 1} onClick={() => update({ page: filters.page - 1 })}>Trước</button><span>{filters.page} / {pages}</span><button type="button" disabled={filters.page >= pages} onClick={() => update({ page: filters.page + 1 })}>Sau</button></nav>}
  </section>;
}
