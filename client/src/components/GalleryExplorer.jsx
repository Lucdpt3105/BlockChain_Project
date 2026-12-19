"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ResilientImage from "./ResilientImage";
import { FiArrowUpRight, FiPlus, FiSearch } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import GallerySocialActions from "./GallerySocialActions";
import { api, assetUrl } from "../utils/api";
import { Navbar } from "./Navbar";

export default function GalleryExplorer({ artworks, pagination, filters }) {
  const router = useRouter();
  const { user, getAccessToken } = useAuth();
  const [social, setSocial] = useState(null);
  const [socialError, setSocialError] = useState("");
  const [socialRetry, setSocialRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setSocial(null); setSocialError("");
    if (!user) return () => controller.abort();
    getAccessToken().then(token => api("/social/me", { token, cache: "no-store", signal: controller.signal }))
      .then(result => { if (!controller.signal.aborted) setSocial({ userId: user.id, ids: result.likedArtworkIds }); })
      .catch(() => { if (!controller.signal.aborted) setSocialError("Không tải được trạng thái đã thích."); });
    return () => controller.abort();
  }, [user?.id, getAccessToken, socialRetry]);
  const socialReady = social?.userId === user?.id && Boolean(social);
  const updateLike = (id, liked) => setSocial(previous => previous ? { ...previous, ids: liked ? [...new Set([...previous.ids, id])] : previous.ids.filter(value => value !== id) } : previous);

  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(filters.search || "");
  const category = filters.category || "all";
  const kind = filters.kind || "all";
  const categories = pagination.categories || [];
  const shown = artworks;
  const update = patch => {
    const next = new URLSearchParams(filters);
    next.delete("limit");
    if (!("page" in patch)) next.set("page", "1");
    Object.entries(patch).forEach(([key, value]) => !value || value === "all" ? next.delete(key) : next.set(key, String(value)));
    startTransition(() => router.replace(`/gallery?${next}`, { scroll: false }));
  };
  const setCategory = value => update({ category: value });
  const setKind = value => update({ kind: value });
  useEffect(() => setQuery(filters.search || ""), [filters.search]);
  useEffect(() => {
    if (query === (filters.search || "")) return;
    const timer = setTimeout(() => update({ search: query }), 350);
    return () => clearTimeout(timer);
  }, [query, filters]);

  return <div className="gallery-shell"><Navbar /><main className="gallery-page content-width">
    <div className="gallery-intro"><div><p className="section-index">KRYPT / GALLERY</p><h1>Nơi tác phẩm <em>được nhìn thấy.</em></h1><p>Đăng ảnh để trưng bày, chia sẻ cảm nhận và theo dõi người sáng tạo bạn yêu thích. Bạn có thể chọn tạo NFT sau.</p></div><Link className="button primary" href="/create"><FiPlus /> Đăng tác phẩm</Link></div>
    <div className="gallery-toolbar"><label className="gallery-search"><FiSearch /><span className="sr-only">Tìm tác phẩm hoặc nghệ sĩ</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Tìm tác phẩm, nghệ sĩ, chủ đề…" /></label><div className="gallery-kind" role="group" aria-label="Loại tác phẩm">{[["all", "Tất cả"], ["showcase", "Trưng bày"], ["nft", "NFT"]].map(([key, label]) => <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)}>{label}</button>)}</div></div>
    {categories.length > 0 && <nav className="gallery-categories" aria-label="Chủ đề"><button type="button" aria-pressed={category === "all"} onClick={() => setCategory("all")}>Mọi chủ đề</button>{categories.map(item => <button type="button" key={item.id} aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.name}</button>)}</nav>}
    <div className="gallery-result-line"><span>{pagination.total} tác phẩm{pending ? " · Đang tải…" : ""}</span><span>Khám phá theo góc nhìn của bạn</span></div>
    {socialError && <p role="alert">{socialError} <button type="button" onClick={() => setSocialRetry(value => value + 1)}>Thử lại</button></p>}
    {shown.length ? <div className="gallery-flow">{shown.map((artwork, index) => <article className="gallery-item" key={artwork.id}><Link className="gallery-image" href={`/artworks/${artwork.id}`}><ResilientImage retry={false} sources={[artwork.thumbnailUrl]} alt={artwork.title} eager={index < 3} sizes="(max-width: 760px) 100vw, 33vw" /><span>{artwork.tokenId ? `NFT #${artwork.tokenId}` : "Trưng bày"}</span></Link><div className="gallery-caption"><div><span className="gallery-category">{artwork.category?.name || "Tác phẩm"}</span><Link href={`/artworks/${artwork.id}`}><h2>{artwork.title} <FiArrowUpRight /></h2></Link><Link className="gallery-artist" href={`/artists/${artwork.artist?.walletAddress || artwork.artist?.id}`}>{artwork.artist?.avatarUrl && <img src={assetUrl(artwork.artist.avatarUrl)} alt="" />}{artwork.artist?.username || "Nghệ sĩ KRYPT"}</Link></div><GallerySocialActions key={`${artwork.id}:${user?.id || "guest"}:${socialReady}`} artwork={artwork} user={user} ready={socialReady} liked={socialReady && social.ids.includes(artwork.id)} getAccessToken={getAccessToken} onChange={updateLike} /></div></article>)}</div> : <div className="gallery-empty"><p>{(filters.search || category !== "all" || kind !== "all") ? "Chưa có tác phẩm phù hợp." : "Gallery chưa có tác phẩm. Hãy đăng tác phẩm đầu tiên."}</p>{(filters.search || category !== "all" || kind !== "all") && <button type="button" className="button quiet" onClick={() => { setQuery(""); update({ search: "", category: "all", kind: "all" }); }}>Xóa bộ lọc</button>}</div>}
    <nav className="gallery-result-line" aria-label="Phân trang Gallery"><button type="button" disabled={pending || pagination.page <= 1} onClick={() => update({ page: pagination.page - 1 })}>Trang trước</button><span>Trang {pagination.page} / {pagination.pages}</span><button type="button" disabled={pending || pagination.page >= pagination.pages} onClick={() => update({ page: pagination.page + 1 })}>Trang sau</button></nav>
  </main></div>;
}
