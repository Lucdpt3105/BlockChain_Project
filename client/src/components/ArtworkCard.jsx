import React, { useState } from "react";
import Image from "next/image";
import { FiArrowUpRight, FiExternalLink } from "react-icons/fi";
import { assetUrl } from "../utils/api";
import { shortenAddress } from "../utils/shortenAddress";

const metadataLink = (uri) => {
  const url = uri?.startsWith("ipfs://") ? `https://ipfs.io/ipfs/${uri.slice(7)}` : uri;
  return /^https?:\/\//i.test(url || "") ? url : null;
};

export const ArtworkCard = ({
  artwork,
  account,
  disabled,
  onBuy,
  onCancel,
  onList,
  onNeedAccess,
  accessLabel,
}) => {
  const [price, setPrice] = useState(artwork.price ? String(artwork.price) : "0.1");
  const isOwner = account && artwork.owner.toLowerCase() === account.toLowerCase();
  const isSeller = account && artwork.seller.toLowerCase() === account.toLowerCase();
  const link = metadataLink(artwork.metadataUri);

  return (
    <article className="artwork-card">
      <div className="artwork-placeholder">
        <Image src={assetUrl(artwork.thumbnailUrl)} alt={artwork.title} fill sizes="(max-width: 640px) 100vw, (max-width: 900px) 50vw, 33vw" />
        <span className="token-number">#{artwork.tokenId}</span>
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
          {shortenAddress(artwork.owner)}{" "}
          <span>{artwork.active ? "Đang bán" : "Trong bộ sưu tập"}</span>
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

        {!artwork.active && isOwner && (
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
