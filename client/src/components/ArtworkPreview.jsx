"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { FiMaximize2, FiX } from "react-icons/fi";
import { assetUrl } from "../utils/api";

export default function ArtworkPreview({ artwork }) {
  const [source, setSource] = useState(assetUrl(artwork.originalIpfsCid || artwork.thumbnailUrl));
  const [loading, setLoading] = useState(Boolean(artwork.originalIpfsCid || artwork.thumbnailUrl));
  const [failed, setFailed] = useState(!Boolean(artwork.originalIpfsCid || artwork.thumbnailUrl));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = event => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  const fallback = () => {
    const thumb = assetUrl(artwork.thumbnailUrl);
    if (source !== thumb && thumb) { setSource(thumb); setLoading(true); }
    else { setFailed(true); setLoading(false); }
  };
  return <>
    <div className="nft-preview">
      {loading && <div className="nft-preview-skeleton" aria-label="Đang tải ảnh tác phẩm" />}
      {source && !failed ? <Image src={source} alt={artwork.title} fill unoptimized priority sizes="(max-width: 760px) 100vw, 55vw" onLoad={() => setLoading(false)} onError={fallback} /> : <div className="nft-preview-fallback">Không tải được ảnh tác phẩm</div>}
      {!failed && !loading && <button type="button" className="nft-preview-expand" aria-label="Xem ảnh kích thước lớn" onClick={() => setOpen(true)}><FiMaximize2 /></button>}
    </div>
    {open && <div className="nft-lightbox" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}><div role="dialog" aria-modal="true" aria-label={`Xem ảnh ${artwork.title}`}><button type="button" autoFocus aria-label="Đóng ảnh" onClick={() => setOpen(false)}><FiX /></button><Image src={source} alt={artwork.title} fill unoptimized sizes="100vw" /></div></div>}
  </>;
}
