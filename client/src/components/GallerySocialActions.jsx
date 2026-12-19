"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { FiHeart, FiMessageCircle } from "react-icons/fi";
import { api } from "../utils/api";

export default function GallerySocialActions({ artwork, user, ready, liked: initialLiked, getAccessToken, onChange }) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(artwork._count?.likes || 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function toggle() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const token = await getAccessToken();
      const result = await api(`/social/artworks/${encodeURIComponent(artwork.id)}/like`, { method: liked ? "DELETE" : "PUT", token });
      setLiked(result.liked); setCount(result.likes); onChange(artwork.id, result.liked);
    } catch (cause) { setError(cause.message); }
    finally { lock.current = false; setBusy(false); }
  }
  const detail = `/artworks/${artwork.id}`;
  return <div className="gallery-social-wrapper"><div className="gallery-social-count">
    {user ? <button type="button" aria-label={`${liked ? "Bỏ thích" : "Thích"} ${artwork.title}`} aria-pressed={liked} disabled={!ready || busy} onClick={toggle}><FiHeart /><span>{count}</span></button> : <Link href={`/login?next=${encodeURIComponent("/gallery")}`} aria-label={`Đăng nhập để thích ${artwork.title}`}><FiHeart /><span>{count}</span></Link>}
    <Link href={`${detail}#comments`} aria-label={`Bình luận về ${artwork.title}`}><FiMessageCircle /><span>{artwork._count?.comments || 0}</span></Link>
  </div>{error && <small className="field-error" role="alert">{error}</small>}</div>;
}
