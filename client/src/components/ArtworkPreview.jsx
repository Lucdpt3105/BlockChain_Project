"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { FiMaximize2, FiX } from "react-icons/fi";
import { assetCandidates } from "../utils/api";

export default function ArtworkPreview({ artwork }) {
  return <Preview key={`${artwork.id}:${artwork.originalIpfsCid}:${artwork.thumbnailUrl}`} artwork={artwork} />;
}

function Preview({ artwork }) {
  const candidates = assetCandidates(artwork.originalIpfsCid, artwork.thumbnailUrl);
  const [index, setIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const source = candidates[index];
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
    if (index + 1 < candidates.length) { setIndex(index + 1); setLoading(true); }
    else { setFailed(true); setLoading(false); }
  };
  return <>
    <div className="nft-preview">
      {loading && <div className="nft-preview-skeleton" aria-label="Đang tải ảnh tác phẩm" />}
      {source && !failed ? <Image key={`${source}:${attempt}`} src={source} alt={artwork.title} fill unoptimized priority sizes="(max-width: 760px) 100vw, 55vw" onLoad={() => setLoading(false)} onError={fallback} /> : <div className="nft-preview-fallback">Không tải được ảnh tác phẩm{candidates.length > 0 && <button type="button" onClick={() => { setIndex(0); setAttempt(value => value + 1); setFailed(false); setLoading(true); }}>Thử tải lại ảnh</button>}</div>}
      {!failed && !loading && <button type="button" className="nft-preview-expand" aria-label="Xem ảnh kích thước lớn" onClick={() => setOpen(true)}><FiMaximize2 /></button>}
    </div>
    {open && <div className="nft-lightbox" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}><div role="dialog" aria-modal="true" aria-label={`Xem ảnh ${artwork.title}`}><button type="button" autoFocus aria-label="Đóng ảnh" onClick={() => setOpen(false)}><FiX /></button><Image src={source} alt={artwork.title} fill unoptimized sizes="100vw" /></div></div>}
  </>;
}
