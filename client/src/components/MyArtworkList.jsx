"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FiGrid, FiList, FiPlus, FiSearch } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import { api } from "../utils/api";
import { useMarketplace } from "../hooks";
import NFTManagementCard from "./NFTManagementCard";

const tabs = [["all", "Tất cả"], ["listed", "Đang mở bán"], ["unlisted", "NFT chưa niêm yết"], ["exhibit", "Trưng bày"], ["draft", "Chờ mint"]];

export default function MyArtworkList() {
  const { user, status, getAccessToken } = useAuth();
  const { currentAccount, isCorrectNetwork, contractsReady, isLoading, listArtwork, cancelListing, updateListingPrice, retrySync, error: transactionError } = useMarketplace();
  const [artworks, setArtworks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all"), [search, setSearch] = useState(""), [sort, setSort] = useState("new"), [view, setView] = useState("grid"), [page, setPage] = useState(1);
  const [reload, setReload] = useState(0), [pendingMint, setPendingMint] = useState(null);
  useEffect(() => {
    try { const pending = JSON.parse(localStorage.getItem("artmarket.pendingSync") || "null"); setPendingMint(pending?.kind === "confirm-mint" && pending.txHash ? pending : null); }
    catch { setPendingMint(null); }
  }, [reload]);
  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    setLoading(true); setError("");
    getAccessToken().then(token => api("/artworks/mine", { token }))
      .then(data => { if (active) setArtworks(data.artworks || []); })
      .catch(cause => { if (active) setError(cause.message || "Không tải được tác phẩm."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, getAccessToken, reload]);
  const canManage = Boolean(user?.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase() && isCorrectNetwork && contractsReady);
  async function manage(item, action, value) {
    const ok = action === "list" ? await listArtwork(item.tokenId, value, item.id) : action === "update" ? await updateListingPrice(item.tokenId, value, item.id) : await cancelListing(item.tokenId, item.id);
    if (ok) setReload(value => value + 1);
    return ok;
  }
  const activeArtworks = artworks.filter(item => !item.archivedAt);
  const created = activeArtworks.filter(item => item.artistId === user?.id);
  const owned = activeArtworks.filter(item => item.ownerId === user?.id && item.artistId !== user?.id);
  const matchesSearch = item => !search || item.title?.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"));
  const byDate = (a, b) => sort === "new" ? new Date(b.createdAt) - new Date(a.createdAt) : new Date(a.createdAt) - new Date(b.createdAt);
  const filtered = created.filter(item => {
    if (tab === "listed" && item.status !== "LISTED") return false;
    if (tab === "unlisted" && (item.tokenId == null || item.status === "LISTED")) return false;
    if (tab === "exhibit" && (item.tokenId != null || item.status !== "DRAFT")) return false;
    if (tab === "draft" && (item.tokenId != null || item.status !== "PENDING")) return false;
    return matchesSearch(item);
  }).sort(byDate);
  const pages = Math.max(1, Math.ceil(filtered.length / 12));
  const currentPage = Math.min(page, pages);
  function card(item, ownedVariant = false) {
    return <NFTManagementCard key={item.id} artwork={item} ownedVariant={ownedVariant}
      pending={pendingMint?.id === item.id && pendingMint.address?.toLowerCase() === user.walletAddress?.toLowerCase() ? pendingMint : null}
      canManage={canManage && item.ownerId === user.id} isLoading={isLoading} onManage={manage}
      onRetrySync={async () => { await retrySync(); setReload(value => value + 1); }} />;
  }
  if (status === "loading") return <p className="page-state">Đang tải tài khoản…</p>;
  if (!user) return <p className="page-state">Hãy <Link href="/login?next=%2Fdashboard%2Fcollection">đăng nhập</Link> để xem tác phẩm của bạn.</p>;
  if (loading) return <div className="studio-loading" aria-label="Đang tải tác phẩm"><div className="studio-skeleton-bar" /><div className="studio-skeleton-grid">{[0, 1, 2].map(index => <div className="studio-skeleton-card" key={index} />)}</div></div>;
  if (error) return <p className="page-state" role="alert">{error}</p>;
  return <div className="studio">
    <header className="studio-header"><div><p className="section-index">KRYPT / CREATOR STUDIO</p><h1>Tác phẩm của bạn.</h1><p>Trưng bày sáng tạo và quản lý NFT của bạn.</p><Link className="text-link" href="/profile/collections">Quản lý bộ sưu tập ↗</Link></div><Link href="/create" className="button primary"><FiPlus /> Đăng tác phẩm</Link></header>
    <div className="studio-stats">{[["Tổng tác phẩm", created.length], ["Đã tạo NFT", created.filter(item => item.tokenId != null).length], ["Đang mở bán", created.filter(item => item.status === "LISTED").length], ["Trưng bày", created.filter(item => item.tokenId == null && item.status === "DRAFT").length]].map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
    <div className="studio-tabs">{tabs.map(([value, label]) => <button type="button" key={value} aria-pressed={tab === value} className={tab === value ? "active" : ""} onClick={() => { setTab(value); setPage(1); }}>{label}</button>)}</div>
    <div className="studio-toolbar"><label className="studio-search"><FiSearch aria-hidden="true" /><input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Tìm theo tên tác phẩm…" aria-label="Tìm tác phẩm" /></label><select value={sort} onChange={event => { setSort(event.target.value); setPage(1); }} aria-label="Sắp xếp"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select><div className="studio-view-switch"><button type="button" className={view === "grid" ? "active" : ""} onClick={() => setView("grid")} aria-label="Dạng lưới"><FiGrid /></button><button type="button" className={view === "list" ? "active" : ""} onClick={() => setView("list")} aria-label="Dạng danh sách"><FiList /></button></div></div>
    {transactionError && <p className="creator-error" role="alert">{transactionError}</p>}
    {filtered.length ? <div className={`studio-grid ${view === "list" ? "as-list" : ""}`}>{filtered.slice((currentPage - 1) * 12, currentPage * 12).map(item => card(item))}</div> : <div className="studio-empty"><h2>Chưa có tác phẩm phù hợp</h2><Link href="/create">Đăng tác phẩm mới</Link></div>}
    {pages > 1 && <nav className="studio-pagination" aria-label="Trang"><button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trước</button><span>{currentPage} / {pages}</span><button disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Sau</button></nav>}
    <section className="studio-owned"><h2>NFT bạn đang sở hữu <span>{owned.length}</span></h2>{owned.length ? <div className={`studio-grid ${view === "list" ? "as-list" : ""}`}>{owned.filter(matchesSearch).sort(byDate).map(item => card(item, true))}</div> : <p>Bạn chưa sở hữu NFT từ nghệ sĩ khác.</p>}</section>
  </div>;
}
