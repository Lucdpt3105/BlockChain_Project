"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { FiArrowUpRight } from "react-icons/fi";
import { assetUrl } from "../utils/api";

function ArtworkImage({ src, alt }) {
  const [failed, setFailed] = useState(false);
  const url = assetUrl(src);
  return <div className="market-card-image">{url && !failed ? <Image src={url} alt={alt} fill unoptimized sizes="(max-width: 640px) 50vw, (max-width: 1000px) 33vw, 25vw" onError={() => setFailed(true)} /> : <span className="market-image-fallback">KRYPT</span>}</div>;
}

const creatorName = creator => creator?.username || (creator?.walletAddress ? `${creator.walletAddress.slice(0, 6)}…${creator.walletAddress.slice(-4)}` : "Nghệ sĩ KRYPT");

export function MarketplaceArtworkCard({ artwork, view }) {
  const listed = artwork.status === "LISTED";
  return <Link href={`/artworks/${artwork.id}`} className={`market-card market-art-card ${view === "list" ? "is-list" : ""}`}>
    <ArtworkImage src={artwork.thumbnailUrl} alt={artwork.title} />
    <div className="market-card-copy">
      <div className="market-creator"><span className="market-avatar">{creatorName(artwork.artist).charAt(0).toUpperCase()}</span><span>{creatorName(artwork.artist)}</span><span className="market-token">#{artwork.tokenId}</span></div>
      <h3>{artwork.title}</h3>
      <p>{artwork.collection?.name || "Tác phẩm độc lập"}</p>
      <div className="market-card-foot"><span className={listed ? "market-status is-listed" : "market-status"}>{listed ? "Đang mở bán" : "Chưa mở bán"}</span><strong>{listed ? `${artwork.price} ETH` : "—"}</strong></div>
      <span className="market-card-cta">Xem chi tiết <FiArrowUpRight /></span>
    </div>
  </Link>;
}

export function MarketplaceCollectionCard({ collection, view }) {
  return <Link href={`/collections/${collection.id}`} className={`market-card market-collection-card ${view === "list" ? "is-list" : ""}`}>
    <ArtworkImage src={collection.coverImage} alt={`Ảnh bìa ${collection.name}`} />
    <div className="market-card-copy">
      <div className="market-creator"><span className="market-avatar">{creatorName(collection.owner).charAt(0).toUpperCase()}</span><span>{creatorName(collection.owner)}</span></div>
      <h3>{collection.name}</h3>
      <p>{creatorName(collection.owner)}</p>
      <div className="market-card-foot"><span>{collection.artworkCount} NFT</span><strong>{collection.floorPrice ? `Giá sàn ${collection.floorPrice} ETH` : "Chưa mở bán"}</strong></div>
      <span className="market-card-cta">Xem bộ sưu tập <FiArrowUpRight /></span>
    </div>
  </Link>;
}
