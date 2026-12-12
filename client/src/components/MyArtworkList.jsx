"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiGrid, FiList, FiPlus, FiSearch, FiX } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import { api, assetUrl } from "../utils/api";
import { useMarketplace } from "../hooks";
import { Navbar } from "./Navbar";
import NFTManagementCard from "./NFTManagementCard";

const labels = { PASSED: "Đạt kiểm tra trùng lặp", APPROVED: "Đã qua kiểm duyệt", REVIEW_REQUIRED: "Chờ kiểm duyệt", REJECTED: "Không được phê duyệt", FAILED: "Kiểm tra thất bại" };
const tabs = [["all", "Tất cả"], ["listed", "Đang mở bán"], ["unlisted", "Chưa niêm yết"], ["review", "Chờ xác minh"], ["draft", "Bản nháp"]];

export default function MyArtworkList() {
  const { user, status, getAccessToken } = useAuth();
  const router = useRouter();
  const { currentAccount, isCorrectNetwork, contractsReady, isLoading, listArtwork, cancelListing, updateListingPrice, retrySync } = useMarketplace();
  const [artworks, setArtworks] = useState([]), [verifications, setVerifications] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [tab, setTab] = useState("all"), [search, setSearch] = useState(""), [sort, setSort] = useState("new"), [view, setView] = useState("grid"), [page, setPage] = useState(1), [selected, setSelected] = useState(null);
  const [reload, setReload] = useState(0), [actionError, setActionError] = useState("");
  const [pendingMint, setPendingMint] = useState(null);
  useEffect(() => { try { const pending = JSON.parse(localStorage.getItem("artmarket.pendingSync") || "null"); setPendingMint(pending?.kind === "confirm-mint" && pending.txHash ? pending : null); } catch { setPendingMint(null); } }, [reload]);
  useEffect(() => { if (status !== "authenticated") return; let active = true; getAccessToken().then(token => Promise.all([api("/artworks/mine", { token }), api("/artworks/verifications/mine", { token })])).then(([mine, checks]) => { if (active) { setArtworks(mine.artworks || []); setVerifications(checks.verifications || []); } }).catch(cause => { if (active) setError(cause.message || "Không tải được tác phẩm."); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [status, getAccessToken, reload]);
  const canManage = Boolean(user?.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase() && isCorrectNetwork && contractsReady);
  async function manage(item, action, value) { setActionError(""); const ok = action === "list" ? await listArtwork(item.tokenId, value, item.id) : action === "update" ? await updateListingPrice(item.tokenId, value, item.id) : await cancelListing(item.tokenId, item.id); if (ok) setReload(v => v + 1); else setActionError("Giao dịch chưa thành công. Kiểm tra thông báo ví."); return ok; }
  const created = artworks.filter(item => item.artistId === user?.id);
  const owned = artworks.filter(item => item.ownerId === user?.id && item.artistId !== user?.id);
  const visibleOwned = owned.filter(item => !search || item.title?.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"))).sort((a,b) => sort === "new" ? new Date(b.createdAt) - new Date(a.createdAt) : new Date(a.createdAt) - new Date(b.createdAt));
  const draftChecks = verifications.filter(item => !item.artworkId);
  const all = [...created, ...draftChecks.map(item => ({ id: item.id, verificationOnly: true, originalName: item.originalName, hasPrivatePreview: item.hasPrivatePreview, expiresAt: item.expiresAt, createdAt: item.checkedAt, verifications: [{ id: item.id, verificationStatus: item.verificationStatus, verificationResult: item.verificationResult, checkedAt: item.checkedAt }] }))];
  const filtered = useMemo(() => all.filter(item => {
    const check = item.verifications?.[0];
    if (tab === "listed" && item.status !== "LISTED") return false;
    if (tab === "unlisted" && (item.verificationOnly || !item.tokenId || item.status === "LISTED")) return false;
    if (tab === "review" && check?.verificationStatus !== "REVIEW_REQUIRED") return false;
    if (tab === "draft" && !item.verificationOnly && item.tokenId) return false;
    return !search || (item.title || item.originalName || "").toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"));
  }).sort((a,b) => sort === "new" ? new Date(b.createdAt) - new Date(a.createdAt) : new Date(a.createdAt) - new Date(b.createdAt)), [all, tab, search, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / 12));
  if (status === "loading" || loading) return <div className="studio-loading" aria-label="Đang tải tác phẩm"><div className="studio-skeleton-bar" /><div className="studio-skeleton-grid">{[0,1,2,3].map(index => <div className="studio-skeleton-card" key={index} />)}</div></div>;
  if (!user) return <p className="page-state">Hãy <Link href="/login?next=%2Fdashboard%2Fcollection">đăng nhập</Link> để xem NFT của bạn.</p>;
  if (error) return <p className="page-state" role="alert">{error}</p>;
  return <div className="studio"><Navbar currentAccount={currentAccount} onNavigate={() => router.push("/gallery")} /><nav className="studio-subnav"><Link href="/dashboard">Tổng quan</Link><Link className="active" href="/dashboard/collection">NFT của tôi</Link><Link href="/profile/collections">Bộ sưu tập</Link><Link href="/profile">Hồ sơ</Link></nav>
    <header className="studio-header"><div><p className="section-index">KRYPT / CREATOR STUDIO</p><h1>Tác phẩm của bạn.</h1><p>Quản lý, sáng tạo và phát hành tài sản số của bạn.</p></div><Link href="/create" className="button primary"><FiPlus /> Tạo NFT mới</Link></header>
    <div className="studio-stats">{[["Tổng tác phẩm", created.length], ["Đã phát hành", created.filter(item => item.tokenId).length], ["Đang mở bán", created.filter(item => item.status === "LISTED").length], ["Chờ xác minh", all.filter(item => item.verifications?.[0]?.verificationStatus === "REVIEW_REQUIRED").length]].map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
    <div className="studio-tabs">{tabs.map(([value, label]) => <button type="button" key={value} className={tab === value ? "active" : ""} onClick={() => { setTab(value); setPage(1); }}>{label}</button>)}</div>
    <div className="studio-toolbar"><label className="studio-search"><FiSearch aria-hidden="true" /><input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Tìm theo tên tác phẩm..." aria-label="Tìm tác phẩm" /></label><select value={sort} onChange={event => setSort(event.target.value)} aria-label="Sắp xếp"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select><div className="studio-view-switch"><button type="button" className={view === "grid" ? "active" : ""} onClick={() => setView("grid")} aria-label="Dạng lưới"><FiGrid /></button><button type="button" className={view === "list" ? "active" : ""} onClick={() => setView("list")} aria-label="Dạng danh sách"><FiList /></button></div></div>
    {actionError && <p className="creator-error" role="alert">{actionError}</p>}
    {filtered.length ? <div className={`studio-grid ${view === "list" ? "as-list" : ""}`}>{filtered.slice((page - 1) * 12, page * 12).map(item => <NFTManagementCard key={item.id} artwork={{ ...item, ownerIsCurrentUser: item.ownerId === user.id }} pending={pendingMint?.id === item.id && pendingMint.address?.toLowerCase() === user.walletAddress?.toLowerCase() ? pendingMint : null} canManage={canManage} isLoading={isLoading} getAccessToken={getAccessToken} onManage={manage} onViewVerification={setSelected} onRetrySync={async () => { await retrySync(); setReload(v => v + 1); }} />)}</div> : <div className="studio-empty"><h2>Chưa có tác phẩm phù hợp</h2><p>Bắt đầu tạo NFT hoặc thử bộ lọc khác.</p><Link href="/create">Tạo NFT mới</Link></div>}
    {pages > 1 && <nav className="studio-pagination" aria-label="Trang"><button disabled={page === 1} onClick={() => setPage(page - 1)}>Trước</button><span>{page} / {pages}</span><button disabled={page === pages} onClick={() => setPage(page + 1)}>Sau</button></nav>}
    <section className="studio-owned"><div className="studio-owned-heading"><div><h2>NFT bạn đang sở hữu <span>{owned.length}</span></h2><p>Quản lý các tài sản số bạn đã sưu tầm và đang sở hữu.</p></div></div>{visibleOwned.length ? <div className={`studio-grid ${view === "list" ? "as-list" : ""}`}>{visibleOwned.map(item => <NFTManagementCard key={item.id} artwork={{ ...item, ownerIsCurrentUser: true }} ownedVariant canManage={canManage} isLoading={isLoading} getAccessToken={getAccessToken} onManage={manage} onViewVerification={setSelected} onRetrySync={retrySync} />)}</div> : <div className="studio-empty"><p>{owned.length ? "Không tìm thấy NFT phù hợp." : "Bạn chưa sở hữu NFT từ nghệ sĩ khác."}</p></div>}</section>
    {selected && <VerificationDrawer id={selected} getAccessToken={getAccessToken} onClose={() => setSelected(null)} />}
  </div>;
}

function VerificationDrawer({ id, getAccessToken, onClose }) {
  const [item, setItem] = useState(null), [error, setError] = useState("");
  const [privatePreview, setPrivatePreview] = useState("");
  const [evidenceFile, setEvidenceFile] = useState(null), [evidenceType, setEvidenceType] = useState("SOURCE_FILE"), [evidenceCount, setEvidenceCount] = useState(0);
  async function uploadEvidence() { if (!evidenceFile) return; try { const token = await getAccessToken(); const body = new FormData(); body.append("file", evidenceFile); body.append("evidenceType", evidenceType); await api(`/artworks/verifications/${id}/evidence`, { method: "POST", token, body }); setEvidenceCount(v => v + 1); setEvidenceFile(null); } catch (cause) { setError(cause.message); } }
  useEffect(() => { let active = true, objectUrl = ""; getAccessToken().then(async token => { const data = await api(`/artworks/verifications/${id}`, { token }); if (active) setItem(data.verification); if (data.verification?.hasPrivatePreview) { const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, ""); const response = await fetch(`${base}/api/artworks/verifications/${id}/preview`, { headers: { Authorization: `Bearer ${token}` } }); if (response.ok) { objectUrl = URL.createObjectURL(await response.blob()); if (active) setPrivatePreview(objectUrl); } } }).catch(cause => { if (active) setError(cause.message); }); return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); }; }, [id, getAccessToken]);
  return <div className="studio-overlay" onClick={onClose}><aside className="studio-drawer" role="dialog" aria-modal="true" aria-label="Kết quả kiểm tra" onClick={event => event.stopPropagation()}><button type="button" className="studio-close" onClick={onClose} aria-label="Đóng"><FiX /></button><h2>Kết quả kiểm tra</h2>{error && <p role="alert">{error}</p>}{!item && !error && <p>Đang tải...</p>}{item && <>{(privatePreview || item.thumbnailUrl) && <img className="studio-drawer-art" src={privatePreview || assetUrl(item.thumbnailUrl)} alt="Tác phẩm đã kiểm tra" />}<p>{labels[item.status] || item.status}</p><p>Kiểm tra lúc {new Date(item.checkedAt).toLocaleString("vi-VN")}</p><h3>Tác phẩm tương đồng</h3>{item.matches?.length ? item.matches.map(match => <Link className="studio-match" key={match.artwork.id} href={`/artworks/${match.artwork.id}`}><img src={assetUrl(match.artwork.thumbnailUrl)} alt="" /><span>{match.artwork.title}<small>{match.similarity.toFixed(1)}% bit tương đồng</small></span></Link>) : <p>Không phát hiện tác phẩm tương đồng.</p>}<h3>Bằng chứng đã gửi</h3><p>{(item.evidence?.length || 0) + evidenceCount} tài liệu</p>{item.status === "REVIEW_REQUIRED" && <div className="creator-evidence"><select value={evidenceType} onChange={event => setEvidenceType(event.target.value)}><option value="SOURCE_FILE">File thiết kế gốc</option><option value="CREATION_PROCESS">Quá trình sáng tác</option><option value="LICENSE">Giấy phép sử dụng</option><option value="OTHER">Tài liệu khác</option></select><input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={event => setEvidenceFile(event.target.files?.[0] || null)} /><button type="button" className="button primary" disabled={!evidenceFile} onClick={uploadEvidence}>Bổ sung bằng chứng</button></div>}{item.reviewReason && <p>Lý do kiểm duyệt: {item.reviewReason}</p>}<details><summary>Thông tin kỹ thuật</summary><code>SHA-256: {item.sha256}</code></details></>}</aside></div>;
}
