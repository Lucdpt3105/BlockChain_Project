"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FiGrid, FiList, FiSearch, FiSliders, FiX } from "react-icons/fi";
import LikedArtworks from "./LikedArtworks";
import { Navbar } from "./Navbar";
import { MarketplaceArtworkCard, MarketplaceCollectionCard } from "./MarketplaceCards";
import { useMarketplace, useWalletBalance } from "../hooks";
import { marketplaceRequest } from "../utils/marketplaceQuery";
import { api } from "../utils/api";

const tabs = [["all", "Tất cả NFT"], ["collections", "Bộ sưu tập"], ["liked", "Đã thích"], ["listed", "Đang mở bán"], ["new", "Mới phát hành"]];
const sorts = [["newest", "Mới nhất"], ["oldest", "Cũ nhất"], ["price_asc", "Giá thấp đến cao"], ["price_desc", "Giá cao đến thấp"], ["recent_sale", "Giao dịch gần đây"]];

export default function CollectionsMarketplace({ initialData, initialQuery }) {
  const router = useRouter();
  const params = useSearchParams();
  const query = params.toString();
  const tab = params.get("tab") || "all";
  const view = params.get("view") === "list" ? "list" : "grid";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const search = params.get("search") || "";
  const [searchInput, setSearchInput] = useState(search);
  const [minInput, setMinInput] = useState(params.get("minPrice") || "");
  const [maxInput, setMaxInput] = useState(params.get("maxPrice") || "");
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const { currentAccount, chainId, isCorrectNetwork } = useMarketplace();
  const { balance } = useWalletBalance(currentAccount, chainId);

  const update = useCallback((patch) => {
    const next = new URLSearchParams(query);
    Object.entries(patch).forEach(([key, value]) => value === null || value === "" ? next.delete(key) : next.set(key, String(value)));
    if (!("page" in patch)) next.delete("page");
    router.replace(`/collections${next.size ? `?${next}` : ""}`, { scroll: false });
  }, [query, router]);

  useEffect(() => setSearchInput(search), [search]);
  useEffect(() => { setMinInput(params.get("minPrice") || ""); setMaxInput(params.get("maxPrice") || ""); }, [query]);
  useEffect(() => {
    if (searchInput === search) return;
    const timer = setTimeout(() => update({ search: searchInput.trim() }), 350);
    return () => clearTimeout(timer);
  }, [searchInput, search, update]);
  useEffect(() => {
    if (tab === "liked") return;
    if (initialData && query === initialQuery && retry === 0) {
      setData(initialData); setLoading(false); setError("");
      return;
    }
    const controller = new AbortController();
    setLoading(true); setError("");
    api(marketplaceRequest(query), { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(() => { if (!controller.signal.aborted) setError("Không tải được dữ liệu. Hãy thử lại."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, tab, page, search, retry, initialData, initialQuery]);

  const selected = ["status", "category", "collection", "minPrice", "maxPrice"].filter(key => params.get(key)).length;
  const isCollections = tab === "collections";
  const records = isCollections ? data?.collections || [] : data?.artworks || [];
  const pages = data?.pages || 1;
  const total = data?.total || 0;

  return <div className="market-page">
    <Navbar currentAccount={currentAccount} balance={balance} isCorrectNetwork={isCorrectNetwork} onNavigate={() => router.push("/gallery")} />
    <main className="content-width market-main">
      <header className="market-heading"><span className="section-index">KRYPT / EXPLORE</span><h1>{tab === "liked" ? "Tác phẩm đã thích." : isCollections ? "Bộ sưu tập NFT." : "Khám phá NFT."}</h1><p>{tab === "liked" ? "Những tác phẩm bạn đã thả tim trong Gallery, bao gồm cả tranh trưng bày và NFT." : "Tìm tác phẩm đã mint trên blockchain, khám phá bộ sưu tập và chọn NFT bạn muốn sở hữu."}</p></header>
      <div className="market-topbar"><div className="market-search"><FiSearch /><input value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder="Tìm NFT, bộ sưu tập, nghệ sĩ hoặc Token ID" aria-label="Tìm kiếm tác phẩm" />{searchInput && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => setSearchInput("")}><FiX /></button>}</div>{!isCollections && tab !== "liked" && <button type="button" className="market-mobile-filter" onClick={() => setDrawer(true)}><FiSliders /> Bộ lọc {selected ? `(${selected})` : ""}</button>}</div>
      <nav className="market-tabs" aria-label="Loại nội dung">{tabs.map(([key, label]) => <button type="button" key={key} className={tab === key ? "active" : ""} onClick={() => update({ tab: key === "all" ? null : key, status: key === "listed" ? null : params.get("status") })}>{label}</button>)}</nav>
      {tab === "liked" ? <LikedArtworks search={search} page={page} view={view} update={update} /> : <div className="market-layout">
        {!isCollections && <><button type="button" className={`market-drawer-backdrop ${drawer ? "open" : ""}`} aria-label="Đóng bộ lọc" onClick={() => setDrawer(false)} /><aside className={`market-filter ${drawer ? "open" : ""}`}><div className="market-filter-head"><strong>Bộ lọc</strong><button type="button" className="market-reset" onClick={() => update({ status: null, category: null, collection: null, minPrice: null, maxPrice: null })}>Đặt lại</button><button type="button" className="market-drawer-close" onClick={() => setDrawer(false)} aria-label="Đóng"><FiX /></button></div>
          <details open><summary>Trạng thái</summary><div className="market-filter-options">{[["", "Tất cả"], ["listed", "Đang mở bán"], ["unlisted", "Chưa niêm yết"]].map(([value, label]) => <label key={label}><input type="radio" name="status" checked={(tab === "listed" ? "listed" : params.get("status") || "") === value} onChange={() => update({ status: value || null, tab: tab === "listed" ? null : tab })} />{label}</label>)}</div></details>
          <details open><summary>Danh mục</summary><div className="market-filter-options"><label><input type="radio" name="category" checked={!params.get("category")} onChange={() => update({ category: null })} />Tất cả</label>{(data?.filters?.categories || []).map(item => <label key={item.id}><input type="radio" name="category" checked={params.get("category") === item.id} onChange={() => update({ category: item.id })} />{item.name}</label>)}</div></details>
          <details><summary>Bộ sưu tập</summary><div className="market-filter-options"><label><input type="radio" name="collection" checked={!params.get("collection")} onChange={() => update({ collection: null })} />Tất cả</label>{(data?.filters?.collections || []).map(item => <label key={item.id}><input type="radio" name="collection" checked={params.get("collection") === item.id} onChange={() => update({ collection: item.id })} />{item.name}</label>)}</div></details>
          <details open><summary>Khoảng giá · ETH</summary><form className="market-price" onSubmit={event => { event.preventDefault(); if (minInput && maxInput && Number(minInput) > Number(maxInput)) { setError("Giá tối thiểu không thể lớn hơn giá tối đa."); return; } update({ minPrice: minInput || null, maxPrice: maxInput || null }); setDrawer(false); }}><div><input aria-label="Giá tối thiểu" type="number" min="0" step="any" placeholder="Tối thiểu" value={minInput} onChange={event => setMinInput(event.target.value)} /><input aria-label="Giá tối đa" type="number" min="0" step="any" placeholder="Tối đa" value={maxInput} onChange={event => setMaxInput(event.target.value)} /></div><button type="submit">Áp dụng</button></form></details>
        </aside></>}
        <section className="market-results"><div className="market-toolbar"><div><strong>{loading ? "Đang tải…" : `${total} ${isCollections ? "bộ sưu tập" : "tác phẩm"}`}</strong>{selected > 0 && !isCollections && <span className="market-active-filters">{selected} bộ lọc đang áp dụng</span>}</div><div className="market-tools">{!isCollections && <select aria-label="Sắp xếp" value={params.get("sort") || "newest"} onChange={event => update({ sort: event.target.value === "newest" ? null : event.target.value })}>{sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}<div className="market-view-toggle"><button type="button" aria-label="Dạng lưới" aria-pressed={view === "grid"} onClick={() => update({ view: null, page })}><FiGrid /></button><button type="button" aria-label="Dạng danh sách" aria-pressed={view === "list"} onClick={() => update({ view: "list", page })}><FiList /></button></div></div></div>
          {error ? <div className="market-state"><p>{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Thử lại</button></div> : loading ? <div className={`market-cards ${view === "list" ? "is-list" : ""}`} aria-label="Đang tải dữ liệu">{Array.from({ length: 8 }, (_, item) => <div className="market-skeleton" key={item}><div /><span /><span /></div>)}</div> : records.length ? <div className={`market-cards ${view === "list" ? "is-list" : ""}`}>{records.map(item => isCollections ? <MarketplaceCollectionCard key={item.id} collection={item} view={view} /> : <MarketplaceArtworkCard key={item.id} artwork={item} view={view} />)}</div> : <div className="market-state"><h2>{search || selected ? "Không tìm thấy kết quả" : "Chưa có dữ liệu"}</h2><p>{search || selected ? "Thử tìm từ khóa khác hoặc xóa bộ lọc." : "Các tác phẩm sẽ xuất hiện tại đây khi được phát hành."}</p>{Boolean(search || selected) && <button type="button" onClick={() => update({ search: null, status: null, category: null, collection: null, minPrice: null, maxPrice: null })}>Xóa tìm kiếm và bộ lọc</button>}</div>}
          {!loading && !error && total > 0 && <nav className="market-pagination" aria-label="Phân trang"><button type="button" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>← Trước</button><span>Trang {page} / {pages}</span><button type="button" disabled={page >= pages} onClick={() => update({ page: page + 1 })}>Sau →</button></nav>}
        </section>
      </div>}
    </main>
  </div>;
}
