"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { assetCandidates, canOptimizeAsset } from "../utils/api";

// Begin the deadline only near the viewport, so offscreen lazy images do not fail.
export default function ResilientImage({ sources, alt, eager = false, optimized = true, sizes = "100vw", className = "", onReady, retry = true }) {
  const candidates = assetCandidates(...sources);
  const identity = candidates.join("|");
  return <ImageAttempt key={identity} {...{ candidates, alt, eager, optimized, sizes, className, onReady, retry }} />;
}
function ImageAttempt({ candidates, alt, eager, optimized, sizes, className, onReady, retry }) {
  const host = useRef(null);
  const [visible, setVisible] = useState(eager);
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [direct, setDirect] = useState(false);
  const source = candidates[index];
  const useOptimizer = optimized && !direct && canOptimizeAsset(source);
  const fail = () => {
    setLoaded(false);
    if (useOptimizer) { setDirect(true); return; }
    setDirect(false);
    setIndex(value => value === index ? value + 1 : value);
  };
  useEffect(() => {
    if (visible) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "300px" });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [visible]);
  useEffect(() => {
    if (!visible || loaded || !source) return;
    const timer = setTimeout(fail, 12000);
    return () => clearTimeout(timer);
  }, [visible, loaded, source, index, attempt, useOptimizer]);
  return <div ref={host} className={`resilient-image ${className}`} aria-busy={Boolean(source && !loaded)}>
    {source ? <>{!loaded && <div className="image-skeleton" aria-label="Đang tải ảnh" />}{visible && <Image key={`${source}:${attempt}:${useOptimizer}`} src={source} alt={alt} fill sizes={sizes} unoptimized={!useOptimizer} loading={eager ? "eager" : "lazy"} style={{ opacity: loaded ? 1 : 0 }} onLoad={() => { setLoaded(true); onReady?.(); }} onError={fail} />}</> : <div className="image-fallback" role="img" aria-label={`${alt} — không tải được ảnh`}><span>Không tải được ảnh</span>{retry && candidates.length > 0 && <button type="button" onClick={event => { event.preventDefault(); event.stopPropagation(); setLoaded(false); setDirect(false); setIndex(0); setAttempt(value => value + 1); }}>Thử lại</button>}</div>}
  </div>;
}
