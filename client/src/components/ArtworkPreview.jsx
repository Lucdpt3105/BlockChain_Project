"use client";

import { useEffect, useState } from "react";
import ResilientImage from "./ResilientImage";
import { FiMaximize2, FiX } from "react-icons/fi";

export default function ArtworkPreview({ artwork }) {
  return <Preview key={`${artwork.id}:${artwork.originalIpfsCid}:${artwork.thumbnailUrl}`} artwork={artwork} />;
}

function Preview({ artwork }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = event => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  return <>
    <div className="nft-preview">
      <ResilientImage sources={[artwork.thumbnailUrl || artwork.originalIpfsCid]} alt={artwork.title} eager sizes="(max-width: 760px) 100vw, 55vw" />
      <button type="button" className="nft-preview-expand" aria-label="Xem ảnh kích thước lớn" onClick={() => setOpen(true)}><FiMaximize2 /></button>
    </div>
    {open && <div className="nft-lightbox" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}><div role="dialog" aria-modal="true" aria-label={`Xem ảnh ${artwork.title}`}><button type="button" autoFocus aria-label="Đóng ảnh" onClick={() => setOpen(false)}><FiX /></button><ResilientImage sources={[artwork.originalIpfsCid, artwork.thumbnailUrl]} alt={artwork.title} eager optimized={false} /></div></div>}
  </>;
}
