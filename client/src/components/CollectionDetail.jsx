"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "../context/AuthContext";
import { CollectionImage } from "./CollectionManager";
import { MarketplaceArtworkCard } from "./MarketplaceCards";

const filters = [["all", "Tất cả"], ["listed", "Đang bán"], ["minted", "Đã mint"], ["exhibit", "Trưng bày"]];

export default function CollectionDetail({ collection, initialFilter = "all" }) {
  const { user } = useAuth();
  const [filter, setFilter] = useState(initialFilter);
  const [search, setSearch] = useState("");
  const artworks = collection.artworks;
  const listed = artworks.filter(item => item.status === "LISTED");
  const filtered = artworks.filter(item => (filter === "all" || filter === "listed" && item.status === "LISTED" || filter === "minted" && item.tokenId != null || filter === "exhibit" && item.tokenId == null) && item.title.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")));
  return <>
    <div className="collection-public-cover"><CollectionImage cover src={collection.coverImageUrl || artworks[0]?.thumbnailUrl} name={collection.name} /></div>
    <header className="collection-public-heading"><CollectionImage src={collection.avatarUrl} name={collection.name} /><div><span className="section-index">KRYPT / COLLECTIONS</span><h1>{collection.name}</h1><p>Tác giả: {collection.owner?.username || collection.owner?.walletAddress || "Nghệ sĩ KRYPT"}</p></div>{user?.id === collection.ownerId && <Link className="button secondary" href={`/profile/collections/${collection.id}`}>Quản lý bộ sưu tập</Link>}</header>
    <p className="collection-description">{collection.description || "Một bộ sưu tập nghệ thuật số trên KRYPT."}</p>
    <div className="collection-public-stats"><span><strong>{artworks.length}</strong> tác phẩm</span><span><strong>{artworks.filter(item => item.tokenId != null).length}</strong> NFT</span><span><strong>{listed.length}</strong> đang bán</span></div>
    <div className="collection-public-toolbar"><nav aria-label="Lọc tác phẩm trong bộ sưu tập">{filters.map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}</nav><input type="search" aria-label="Tìm trong bộ sưu tập" placeholder="Tìm tên tác phẩm…" value={search} onChange={event => setSearch(event.target.value)} /></div>
    {filtered.length ? <div className="market-cards">{filtered.map(artwork => <MarketplaceArtworkCard key={artwork.id} artwork={{ ...artwork, collection: { name: collection.name } }} view="grid" />)}</div> : <div className="market-state"><h2>{artworks.length ? "Không có tác phẩm phù hợp" : "Chưa có tác phẩm"}</h2><p>{artworks.length ? "Thử từ khóa hoặc bộ lọc khác." : "Tác giả chưa đăng tác phẩm trong bộ sưu tập này."}</p>{user?.id === collection.ownerId && <Link className="text-link" href={`/profile/collections/${collection.id}`}>Thêm tác phẩm vào bộ sưu tập ↗</Link>}</div>}
  </>;
}
