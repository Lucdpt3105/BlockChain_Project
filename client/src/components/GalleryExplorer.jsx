"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FiArrowUpRight, FiHeart, FiMessageCircle, FiPlus, FiSearch } from "react-icons/fi";
import { assetUrl } from "../utils/api";
import { Navbar } from "./Navbar";

export default function GalleryExplorer({ artworks }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [kind, setKind] = useState("all");
  const categories = useMemo(() => [...new Map(artworks.filter(item => item.category).map(item => [item.category.id, item.category])).values()], [artworks]);
  const shown = useMemo(() => artworks.filter(item => {
    if (category !== "all" && item.categoryId !== category) return false;
    if (kind === "showcase" && item.tokenId) return false;
    if (kind === "nft" && !item.tokenId) return false;
    const text = `${item.title} ${item.artist?.username || ""} ${item.category?.name || ""}`.toLocaleLowerCase("vi-VN");
    return text.includes(query.trim().toLocaleLowerCase("vi-VN"));
  }), [artworks, query, category, kind]);

  return <div className="gallery-shell"><Navbar /><main className="gallery-page content-width">
    <div className="gallery-intro"><div><p className="section-index">KRYPT / GALLERY</p><h1>Nơi tác phẩm <em>được nhìn thấy.</em></h1><p>Đăng ảnh để trưng bày, chia sẻ cảm nhận và theo dõi người sáng tạo bạn yêu thích. Bạn có thể chọn tạo NFT sau.</p></div><Link className="button primary" href="/create"><FiPlus /> Đăng tác phẩm</Link></div>
    <div className="gallery-toolbar"><label className="gallery-search"><FiSearch /><span className="sr-only">Tìm tác phẩm hoặc nghệ sĩ</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Tìm tác phẩm, nghệ sĩ, chủ đề…" /></label><div className="gallery-kind" role="group" aria-label="Loại tác phẩm">{[["all", "Tất cả"], ["showcase", "Trưng bày"], ["nft", "NFT"]].map(([key, label]) => <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)}>{label}</button>)}</div></div>
    {categories.length > 0 && <nav className="gallery-categories" aria-label="Chủ đề"><button type="button" aria-pressed={category === "all"} onClick={() => setCategory("all")}>Mọi chủ đề</button>{categories.map(item => <button type="button" key={item.id} aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.name}</button>)}</nav>}
    <div className="gallery-result-line"><span>{shown.length} tác phẩm</span><span>Khám phá theo góc nhìn của bạn</span></div>
    {shown.length ? <div className="gallery-flow">{shown.map((artwork, index) => <article className="gallery-item" key={artwork.id}><Link className="gallery-image" href={`/artworks/${artwork.id}`}><img src={assetUrl(artwork.thumbnailUrl)} alt={artwork.title} loading={index < 3 ? "eager" : "lazy"} /><span>{artwork.tokenId ? `NFT #${artwork.tokenId}` : "Trưng bày"}</span></Link><div className="gallery-caption"><div><span className="gallery-category">{artwork.category?.name || "Tác phẩm"}</span><Link href={`/artworks/${artwork.id}`}><h2>{artwork.title} <FiArrowUpRight /></h2></Link><Link className="gallery-artist" href={`/artists/${artwork.artist?.walletAddress || artwork.artist?.id}`}>{artwork.artist?.avatarUrl && <img src={assetUrl(artwork.artist.avatarUrl)} alt="" />}{artwork.artist?.username || "Nghệ sĩ KRYPT"}</Link></div><div className="gallery-social-count"><span><FiHeart /> {artwork._count?.likes || 0}</span><span><FiMessageCircle /> {artwork._count?.comments || 0}</span></div></div></article>)}</div> : <div className="gallery-empty"><p>{artworks.length ? "Chưa có tác phẩm phù hợp." : "Gallery chưa có tác phẩm. Hãy đăng tác phẩm đầu tiên."}</p>{artworks.length && <button type="button" className="button quiet" onClick={() => { setQuery(""); setCategory("all"); setKind("all"); }}>Xóa bộ lọc</button>}</div>}
  </main></div>;
}
