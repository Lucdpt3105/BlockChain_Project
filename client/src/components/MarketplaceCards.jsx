"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { FiArrowUpRight } from "react-icons/fi";
import { assetUrl } from "../utils/api";
import { formatEthPrice } from "../utils/formatEthPrice";

function ArtworkImage({ src, alt }) {
  const [failed, setFailed] = useState(false);
  const url = assetUrl(src);
  return <div className="market-card-image">{url && !failed ? <Image src={url} alt={alt} fill unoptimized sizes="(max-width: 640px) 50vw, (max-width: 1000px) 33vw, 25vw" onError={() => setFailed(true)} /> : <span className="market-image-fallback">KRYPT</span>}</div>;
}

const creatorName = creator => creator?.username || (creator?.walletAddress ? `${creator.walletAddress.slice(0, 6)}…${creator.walletAddress.slice(-4)}` : "Nghệ sĩ KRYPT");

export function MarketplaceArtworkCard({ artwork, view }) {
  const listed = artwork.status === "LISTED";
  return <Link href={`/artworks/${artwork.id}`} className={`market-card market-art-card ${view === "list" ? "is-list" : ""}`}>
    <div className="market-card-header"><span className="market-avatar">{creatorName(artwork.artist).charAt(0).toUpperCase()}</span><span className="market-creator-name"><small>Creator</small><strong>{creatorName(artwork.artist)}</strong></span><span className="market-token">{artwork.tokenId ? `#${artwork.tokenId}` : "Trưng bày"}</span></div>
    <ArtworkImage src={artwork.thumbnailUrl} alt={artwork.title} />
    <div className="market-card-copy">
      <h3>{artwork.title}</h3>
      <p>{artwork.collection?.name || artwork.category?.name || "Tác phẩm độc lập"}</p>
      <div className="market-card-foot"><span className={listed ? "market-status is-listed" : "market-status"}>{listed ? "Đang mở bán" : artwork.tokenId ? "Chưa mở bán" : "Trưng bày miễn phí"}</span><strong>{listed ? `${formatEthPrice(artwork.price)} ETH` : "—"}</strong></div>
      <span className="market-card-cta">Xem chi tiết <FiArrowUpRight /></span>
    </div>
  </Link>;
}

export function MarketplaceCollectionCard({ collection, view }) {
  return <Link href={`/collections/${collection.id}?nftOnly=1`} className={`market-card market-collection-card ${view === "list" ? "is-list" : ""}`}>
    <div className="market-card-header"><span className="market-avatar">{creatorName(collection.owner).charAt(0).toUpperCase()}</span><span className="market-creator-name"><small>Creator</small><strong>{creatorName(collection.owner)}</strong></span></div>
    <ArtworkImage src={collection.coverImage} alt={`Ảnh bìa ${collection.name}`} />
    <div className="market-card-copy">
      <h3>{collection.name}</h3>
      <p>{creatorName(collection.owner)}</p>
      <div className="market-card-foot"><span>{collection.artworkCount} tác phẩm</span><strong>{collection.floorPrice ? `Giá sàn ${formatEthPrice(collection.floorPrice)} ETH` : "Chưa mở bán"}</strong></div>
      <span className="market-card-cta">Xem bộ sưu tập <FiArrowUpRight /></span>
    </div>
  </Link>;
}
