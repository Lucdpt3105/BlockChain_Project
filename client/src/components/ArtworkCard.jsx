import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { FiArrowUpRight, FiExternalLink } from "react-icons/fi";
import { assetUrl } from "../utils/api";
import { shortenAddress } from "../utils/shortenAddress";

const metadataLink = (uri) => {
  const url = uri?.startsWith("ipfs://") ? `https://ipfs.io/ipfs/${uri.slice(7)}` : uri;
  return /^https?:\/\//i.test(url || "") ? url : null;
};

export const ArtworkCard = ({
  artwork,
  user,
  account,
  disabled,
  onBuy,
  onCancel,
  onList,
  onNeedAccess,
  accessLabel,
}) => {
  const [price, setPrice] = useState(Number(artwork.price) > 0 ? String(artwork.price) : "0.1");
  const isOwner = Boolean((artwork.ownerId && artwork.ownerId === user?.id) || (account && artwork.owner?.toLowerCase() === account.toLowerCase()));
  const isSeller = Boolean(account && artwork.seller?.toLowerCase() === account.toLowerCase());
  const link = metadataLink(artwork.metadataUri);

  return (
    <article className="artwork-card">
      <div className="artwork-placeholder">
        <Image src={assetUrl(artwork.thumbnailUrl)} alt={artwork.title} fill sizes="(max-width: 640px) 100vw, (max-width: 900px) 50vw, 33vw" />
        <span className="token-number">{artwork.tokenId ? `#${artwork.tokenId}` : "Trưng bày"}</span>
      </div>

      <div className="artwork-body">
        <div className="row">
          <h3>{artwork.title}</h3>
          {artwork.active && (
            <strong>
              {artwork.price} <small>ETH</small>
            </strong>
          )}
        </div>

        <p className="owner">
          {artwork.artist?.username || (artwork.owner ? shortenAddress(artwork.owner) : "Nghệ sĩ KRYPT")}{" "}
          <span>{artwork.active ? "Đang bán" : artwork.tokenId ? "Trong bộ sưu tập" : "Đang trưng bày"}</span>
        </p>

        <details>
          <summary>Chi tiết</summary>
          {artwork.description && (
            <p className="artwork-description">{artwork.description}</p>
          )}
          <p className="metadata">{artwork.metadataUri}</p>
          {link && (
            <a className="text-link" href={link} target="_blank" rel="noreferrer">
              Mở metadata <FiExternalLink />
            </a>
          )}
        </details>

        {artwork.active && !isSeller && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => accessLabel ? onNeedAccess() : onBuy(artwork.tokenId, artwork.price)}
            className="button primary full"
          >
            {accessLabel || "Mua NFT"} <FiArrowUpRight />
          </button>
        )}

        {artwork.active && isSeller && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onCancel(artwork.tokenId)}
            className="button secondary full"
          >
            Hủy niêm yết
          </button>
        )}

        {!artwork.tokenId && <Link className="button secondary full" href={`/artworks/${artwork.id}`}>Xem tác phẩm</Link>}
        {!artwork.active && isOwner && artwork.tokenId && (
          <form
            className="listing-form"
            onSubmit={(event) => {
              event.preventDefault();
              onList(artwork.tokenId, price);
            }}
          >
            <label htmlFor={`price-${artwork.tokenId}`}>Giá bán · ETH</label>
            <div className="row">
              <input
                id={`price-${artwork.tokenId}`}
                required
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                type="number"
                min="0.000001"
                step="any"
              />
              <button type="submit" disabled={disabled} className="button primary">
                Đăng bán
              </button>
            </div>
          </form>
        )}
      </div>
    </article>
  );
};
