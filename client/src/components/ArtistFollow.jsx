"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "../context/AuthContext";
import { api } from "../utils/api";

export default function ArtistFollow({ artistId }) {
  const { user, getAccessToken } = useAuth();
  const [followers, setFollowers] = useState(null);
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { let active = true; api(`/social/artists/${encodeURIComponent(artistId)}`).then(result => { if (active) setFollowers(result.followers); }).catch(() => {}); return () => { active = false; }; }, [artistId]);
  useEffect(() => { if (!user) return; let active = true; getAccessToken().then(token => api("/social/me", { token })).then(result => { if (active) setFollowing(result.followedArtistIds.includes(artistId)); }).catch(() => {}); return () => { active = false; }; }, [user?.id, artistId]);
  async function toggle() {
    setBusy(true); setError("");
    try { const token = await getAccessToken(); const result = await api(`/social/artists/${encodeURIComponent(artistId)}/follow`, { method: following ? "DELETE" : "PUT", token }); setFollowing(result.following); setFollowers(result.followers); }
    catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }
  return <div className="artist-follow"><span>{followers ?? "—"} người theo dõi</span>{user?.id === artistId ? null : user ? <button className="button secondary" type="button" disabled={busy} aria-pressed={following} onClick={toggle}>{following ? "Đang theo dõi" : "Theo dõi"}</button> : <Link className="button secondary" href="/login">Đăng nhập để theo dõi</Link>}{error && <small role="alert">{error}</small>}</div>;
}
