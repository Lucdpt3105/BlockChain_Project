"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FiHeart, FiMessageCircle } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import { api } from "../utils/api";

export default function ArtworkSocial({ artworkId }) {
  const { user, getAccessToken } = useAuth();
  const [data, setData] = useState(null);
  const [liked, setLiked] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api(`/social/artworks/${encodeURIComponent(artworkId)}`).then(result => { if (active) setData(result); }).catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [artworkId]);
  useEffect(() => {
    if (!user || !data) { setLiked(false); return; }
    let active = true;
    getAccessToken().then(token => api("/social/me", { token })).then(result => { if (active) setLiked(result.likedArtworkIds.includes(artworkId)); }).catch(() => {});
    return () => { active = false; };
  }, [user?.id, artworkId, Boolean(data)]);

  async function toggleLike() {
    setBusy(true); setError("");
    try {
      const token = await getAccessToken();
      const result = await api(`/social/artworks/${encodeURIComponent(artworkId)}/like`, { method: liked ? "DELETE" : "PUT", token });
      setLiked(result.liked);
      setData(previous => ({ ...previous, likes: result.likes }));
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }
  async function submit(event) {
    event.preventDefault();
    if (!body.trim()) return;
    setBusy(true); setError("");
    try {
      const token = await getAccessToken();
      const result = await api(`/social/artworks/${encodeURIComponent(artworkId)}/comments`, { method: "POST", token, body: { body } });
      setData(previous => ({ ...previous, comments: previous.comments + 1, entries: [result.comment, ...previous.entries] }));
      setBody("");
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }
  async function remove(commentId) {
    setBusy(true); setError("");
    try {
      const token = await getAccessToken();
      await api(`/social/artworks/${encodeURIComponent(artworkId)}/comments/${encodeURIComponent(commentId)}`, { method: "DELETE", token });
      setData(previous => ({ ...previous, comments: previous.comments - 1, entries: previous.entries.filter(item => item.id !== commentId) }));
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }

  return <section id="comments" className="artwork-social" aria-label="Tương tác tác phẩm">
    <div className="artwork-social-heading"><span className="section-index">CỘNG ĐỒNG</span><h2>Cuộc trò chuyện quanh tác phẩm</h2></div>
    <div className="artwork-social-actions">
      <button type="button" className={liked ? "is-active" : ""} disabled={!user || busy || !data} onClick={toggleLike} aria-pressed={liked}><FiHeart /> {data?.likes ?? 0} lượt thích</button>
      <button type="button" onClick={() => { document.getElementById("artwork-comment")?.focus(); document.getElementById("comments")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><FiMessageCircle /> {data?.comments ?? 0} bình luận</button>
      {!user && <Link href={`/login?next=${encodeURIComponent(`/artworks/${artworkId}`)}`}>Đăng nhập để tương tác</Link>}
    </div>
    {user && <form className="artwork-comment-form" onSubmit={submit}><label htmlFor="artwork-comment">Chia sẻ cảm nhận</label><textarea id="artwork-comment" value={body} onChange={event => setBody(event.target.value)} maxLength={1000} rows={3} placeholder="Bạn nghĩ gì về tác phẩm này?" /><button className="button primary" type="submit" disabled={busy || !body.trim()}>Đăng bình luận</button></form>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="artwork-comments">{data?.entries?.length ? data.entries.map(entry => <article key={entry.id}><div><strong>{entry.user.username || "Thành viên KRYPT"}</strong><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleDateString("vi-VN")}</time></div><p>{entry.body}</p>{user && (user.id === entry.userId || user.role === "ADMIN") && <button type="button" disabled={busy} onClick={() => remove(entry.id)}>Xóa</button>}</article>) : <p className="page-state">Chưa có bình luận. Hãy bắt đầu cuộc trò chuyện.</p>}</div>
  </section>;
}
