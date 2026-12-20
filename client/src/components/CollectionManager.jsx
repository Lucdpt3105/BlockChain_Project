"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { api, assetUrl } from "../utils/api";

const emptyForm = { name: "", description: "", avatarUrl: "", coverImageUrl: "" };

function CollectionImage({ src, name, cover = false }) {
  return <div className={cover ? "collection-cover" : "collection-avatar"}>{src ? <img src={assetUrl(src)} alt={cover ? `Ảnh bìa ${name}` : `Ảnh đại diện ${name}`} /> : <span aria-hidden="true">{cover ? "KRYPT / COLLECTION" : (name || "K").charAt(0).toUpperCase()}</span>}</div>;
}

export { CollectionImage };

export default function CollectionManager({ collectionId }) {
  const { user, getAccessToken } = useAuth();
  const router = useRouter();
  const [collections, setCollections] = useState([]);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const [artworkId, setArtworkId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setData(null); setForm(emptyForm); setNotice(""); setConfirmDelete(false); setArtworkId("");
    getAccessToken().then(token => api(collectionId ? `/collections/${encodeURIComponent(collectionId)}/manage` : "/collections/mine", { token, cache: "no-store" })).then(result => {
      if (!active) return;
      if (collectionId) { setData(result); setForm({ ...emptyForm, ...Object.fromEntries(Object.keys(emptyForm).map(key => [key, result.collection[key] || ""])) }); }
      else setCollections(result.collections || []);
    }).catch(cause => { if (active) setError(cause.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [collectionId, getAccessToken, user.id, retry]);

  const update = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  async function upload(file, kind) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024) { setError("Chọn ảnh JPG, PNG hoặc WebP tối đa 4 MB."); return; }
    setUploading(true); setError(""); setNotice("");
    try {
      const body = new FormData(); body.set("image", file); body.set("kind", kind);
      const result = await api("/collections/images", { method: "POST", token: await getAccessToken(), body });
      update(kind === "cover" ? "coverImageUrl" : "avatarUrl", result.url);
    } catch (cause) { setError(cause.message); }
    finally { setUploading(false); }
  }
  async function save(event) {
    event.preventDefault(); setError(""); setNotice(""); setBusy(true);
    try {
      const result = await api(collectionId ? `/collections/${encodeURIComponent(collectionId)}` : "/collections", { method: collectionId ? "PUT" : "POST", token: await getAccessToken(), body: { ...form, name: form.name.trim(), description: form.description.trim() } });
      if (!collectionId) router.push(`/profile/collections/${result.collection.id}`);
      else { setData(previous => ({ ...previous, collection: { ...previous.collection, ...result.collection } })); setNotice("Đã lưu bộ sưu tập."); router.refresh(); }
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }
  async function changeArtwork(id, remove = false) {
    setBusy(true); setError(""); setNotice("");
    try {
      const token = await getAccessToken();
      await api(`/collections/${encodeURIComponent(collectionId)}/artworks`, { method: remove ? "DELETE" : "POST", token, body: { artworkId: id } });
      setData(await api(`/collections/${encodeURIComponent(collectionId)}/manage`, { token, cache: "no-store" }));
      setArtworkId(""); setNotice(remove ? "Đã gỡ tác phẩm khỏi bộ sưu tập." : "Đã thêm tác phẩm vào bộ sưu tập."); router.refresh();
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }
  async function removeCollection() {
    setBusy(true); setError("");
    try { await api(`/collections/${encodeURIComponent(collectionId)}`, { method: "DELETE", token: await getAccessToken() }); router.push("/profile/collections"); router.refresh(); }
    catch (cause) { setError(cause.message); setBusy(false); }
  }

  if (loading) return <p role="status">Đang tải bộ sưu tập…</p>;
  if (collectionId && !data) return <div><p role="alert" className="auth-error">{error || "Không tải được bộ sưu tập."}</p><button type="button" className="button secondary" onClick={() => setRetry(value => value + 1)}>Thử lại</button> <Link href="/profile/collections">Về bộ sưu tập của tôi</Link></div>;
  const disabled = busy || uploading;
  return <section className="collection-manager" aria-label="Quản lý bộ sưu tập">
    <div className="collection-heading"><div><span className="section-index">KRYPT / COLLECTIONS</span><h2>{collectionId ? "Quản lý bộ sưu tập" : "Bộ sưu tập của tôi"}</h2><p>Gom các tác phẩm cùng chủ đề. NFT vẫn thuộc bộ sưu tập khi đổi chủ sở hữu.</p></div>{collectionId ? <Link className="button secondary" href={`/collections/${collectionId}`}>Xem trang công khai ↗</Link> : <button type="button" className="button primary" disabled={disabled || creating} onClick={() => { setCreating(true); setForm(emptyForm); setError(""); }}>Tạo bộ sưu tập</button>}</div>
    {error && <p className="auth-error" role="alert">{error}</p>}
    {!collectionId && !creating && error && <button type="button" className="button secondary" onClick={() => setRetry(value => value + 1)}>Thử tải lại</button>}
    {notice && <p className="auth-success" role="status">{notice}</p>}
    {(collectionId || creating) && <div className="collection-editor"><form onSubmit={save} className="collection-form">
      <fieldset disabled={disabled}><legend>{collectionId ? "Thông tin bộ sưu tập" : "Bộ sưu tập mới"}</legend>
        <label htmlFor="collection-name">Tên bộ sưu tập</label><input id="collection-name" required minLength={3} maxLength={80} value={form.name} onChange={event => update("name", event.target.value)} placeholder="Ví dụ: Sài Gòn về đêm" />
        <label htmlFor="collection-description">Mô tả · tùy chọn</label><textarea id="collection-description" rows={4} maxLength={500} value={form.description} onChange={event => update("description", event.target.value)} placeholder="Kể câu chuyện đằng sau bộ sưu tập" />
        <label htmlFor="collection-avatar">Ảnh đại diện · tùy chọn</label><input id="collection-avatar" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { upload(event.target.files?.[0], "avatar"); event.target.value = ""; }} />{form.avatarUrl && <button type="button" className="text-link" onClick={() => update("avatarUrl", "")}>Bỏ ảnh đại diện</button>}
        <label htmlFor="collection-cover">Ảnh bìa · tùy chọn</label><input id="collection-cover" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { upload(event.target.files?.[0], "cover"); event.target.value = ""; }} />{form.coverImageUrl && <button type="button" className="text-link" onClick={() => update("coverImageUrl", "")}>Bỏ ảnh bìa</button>}
        <p className="form-hint">JPG, PNG hoặc WebP, tối đa 4 MB. Ảnh đại diện hình vuông; ảnh bìa nằm ngang.</p>
        <div className="collection-actions"><button className="button primary" type="submit">{busy ? "Đang lưu…" : collectionId ? "Lưu thay đổi" : "Tạo bộ sưu tập mới"}</button>{!collectionId && <button className="button secondary" type="button" onClick={() => setCreating(false)}>Hủy</button>}</div>
      </fieldset>{uploading && <p role="status">Đang tải ảnh lên…</p>}
    </form><aside className="collection-preview" aria-label="Xem trước bộ sưu tập"><CollectionImage cover src={form.coverImageUrl} name={form.name} /><CollectionImage src={form.avatarUrl} name={form.name} /><h3>{form.name || "Tên bộ sưu tập"}</h3><p>{form.description || "Câu chuyện về bộ sưu tập của bạn."}</p></aside></div>}
    {!collectionId && <div className="collection-library">{collections.length ? collections.map(item => <article className="collection-library-card" key={item.id}><CollectionImage cover src={item.coverImageUrl} name={item.name} /><div><CollectionImage src={item.avatarUrl} name={item.name} /><h3>{item.name}</h3><p>{item._count?.artworks || 0} tác phẩm</p><div className="collection-actions"><Link className="button secondary" href={`/profile/collections/${item.id}`}>Quản lý</Link><Link className="text-link" href={`/collections/${item.id}`}>Xem công khai ↗</Link></div></div></article>) : !error && <div className="collection-empty"><h3>Bắt đầu bộ sưu tập đầu tiên</h3><p>Đặt tên cho một chủ đề rồi thêm những tác phẩm do bạn sáng tác.</p></div>}</div>}
    {collectionId && <>
      <section className="collection-members"><div className="collection-heading"><h3>Tác phẩm trong bộ sưu tập ({data.collection.artworks.length})</h3><Link className="text-link" href="/create">Đăng tác phẩm mới ↗</Link></div>
        <form className="collection-add" onSubmit={event => { event.preventDefault(); if (artworkId) changeArtwork(artworkId); }}><label htmlFor="collection-artwork">Thêm tác phẩm đã đăng</label><div><select id="collection-artwork" value={artworkId} disabled={disabled || !data.availableArtworks.length} onChange={event => setArtworkId(event.target.value)}><option value="">{data.availableArtworks.length ? "Chọn tác phẩm của bạn" : "Chưa có tác phẩm chưa thuộc bộ sưu tập"}</option>{data.availableArtworks.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select><button className="button secondary" disabled={disabled || !artworkId} type="submit">Thêm tác phẩm</button></div><p className="form-hint">Chỉ thêm tác phẩm do bạn sáng tác. Muốn chuyển bộ sưu tập, hãy gỡ tác phẩm khỏi bộ cũ trước.</p></form>
        {data.collection.artworks.length ? <ul className="collection-member-list">{data.collection.artworks.map(item => <li key={item.id}><img src={assetUrl(item.thumbnailUrl)} alt="" /><div><Link href={`/artworks/${item.id}`}>{item.title}</Link><small>{item.tokenId == null ? item.status === "PENDING" ? "Chờ mint" : "Trưng bày" : item.status === "LISTED" ? "Đang mở bán" : "Đã mint"}{item.ownerId !== user.id ? " · Đã đổi chủ sở hữu" : ""}</small></div><button type="button" disabled={disabled} onClick={() => changeArtwork(item.id, true)}>Gỡ khỏi bộ</button></li>)}</ul> : <p className="collection-empty">Chưa có tác phẩm. Chọn tác phẩm đã đăng ở trên hoặc đăng tác phẩm mới.</p>}
      </section>
      <section className="collection-danger"><h3>Xóa bộ sưu tập</h3><p>Xóa cách nhóm trên KRYPT. Tác phẩm, NFT, quyền sở hữu và lịch sử giao dịch vẫn được giữ.</p>{confirmDelete ? <div role="group" aria-label="Xác nhận xóa bộ sưu tập"><p>Bạn có chắc muốn xóa “{data.collection.name}”?</p><div className="collection-actions"><button className="button danger" type="button" disabled={disabled} onClick={removeCollection}>Xác nhận xóa bộ sưu tập</button><button className="button secondary" type="button" disabled={disabled} onClick={() => setConfirmDelete(false)}>Hủy xóa</button></div></div> : <button className="button secondary" type="button" disabled={disabled} onClick={() => setConfirmDelete(true)}>Xóa bộ sưu tập</button>}</section>
      <Link className="text-link" href="/profile/collections">← Tất cả bộ sưu tập của tôi</Link>
    </>}
  </section>;
}
