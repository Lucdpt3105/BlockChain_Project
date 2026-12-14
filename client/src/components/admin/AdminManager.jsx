"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Search, Pencil, Archive, Trash2, RotateCcw, LockKeyhole, Eye, ChevronLeft, ChevronRight, Loader2, Image as ImageIcon } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, assetUrl } from "@/utils/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";

const config = {
  artworks: { title: "Tác phẩm", singular: "tác phẩm", description: "Biên tập thông tin hiển thị, phân loại và quản lý tác phẩm.", filters: [["all", "Tất cả tác phẩm"], ["visible", "Chưa lưu trữ"], ["archived", "Đã lưu trữ"]] },
  categories: { title: "Danh mục", singular: "danh mục", description: "Tạo các chủ đề giúp người xem khám phá tác phẩm.", filters: [] },
  collections: { title: "Bộ sưu tập", singular: "bộ sưu tập", description: "Quản lý tên, mô tả và nội dung của các bộ sưu tập.", filters: [] },
  users: { title: "Tài khoản", singular: "tài khoản", description: "Quản lý thành viên, phân quyền và kiểm soát truy cập.", filters: [["all", "Tất cả tài khoản"], ["ACTIVE", "Đang hoạt động"], ["DISABLED", "Đã khóa"], ["ADMIN", "Quản trị viên"], ["USER", "Thành viên"]] },
};
const statusLabels = { DRAFT: "Đã mint", PENDING: "Chờ mint", LISTED: "Đang niêm yết", SOLD: "Đã bán", CANCELED: "Đã hủy" };
const artworkStatusLabel = artwork => artwork.status === "DRAFT" && !artwork.tokenId ? "Đang trưng bày" : statusLabels[artwork.status] || artwork.status;
const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50";
const portalClass = "admin-theme w-[calc(100%-2rem)] max-h-[90dvh] overflow-y-auto rounded-xl border-border text-foreground [&_label]:m-0 [&_h2]:m-0";
const titleOf = row => row.title || row.name || row.username || row.email || "Chưa đặt tên";
const dateOf = date => new Date(date).toLocaleDateString("vi-VN");

function Field({ id, label, children, hint }) {
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label>{children}{hint && <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}</div>;
}

async function allOptions(kind, token) {
  const rows = [];
  let page = 1, pages = 1;
  do {
    const result = await api(`/admin/${kind}?limit=50&page=${page}`, { token });
    rows.push(...result.rows); pages = result.pages; page += 1;
  } while (page <= pages);
  return rows;
}

export default function AdminManager({ kind }) {
  const { user, getAccessToken } = useAuth();
  const meta = config[kind];
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState({ search: "", status: "all", page: 1 });
  const [data, setData] = useState({ rows: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState(null);
  const [values, setValues] = useState({});
  const [options, setOptions] = useState({ categories: [], collections: [] });
  const [editorLoading, setEditorLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [confirmError, setConfirmError] = useState("");
  const editorRequest = useRef(0);

  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    getAccessToken().then(token => api(`/admin/${kind}?${new URLSearchParams({ ...query, limit: 12 })}`, { token })).then(result => {
      if (!active) return;
      if (query.page > result.pages) { setQuery(value => ({ ...value, page: result.pages })); return; }
      setData(result);
    }).catch(error => { if (active) { setError(error.message); setData({ rows: [], total: 0, pages: 1 }); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [kind, query, revision, getAccessToken]);

  function update(name, value) { setValues(current => ({ ...current, [name]: value })); }
  function reload(message) { setNotice(message); setRevision(value => value + 1); }
  function closeEditor() { if (!busy) { editorRequest.current += 1; setEditor(null); setEditorLoading(false); } }

  async function openEditor(row = null, readOnly = false) {
    const requestId = ++editorRequest.current;
    setFormError(""); setOptions({ categories: [], collections: [] });
    setValues({ name: "", title: "", description: "", slug: "", username: "", walletAddress: "", role: "USER", accountStatus: "ACTIVE", bio: "", price: "0.01", categoryId: "", collectionId: "" });
    setEditor({ id: row?.id, readOnly });
    if (!row) { setEditorLoading(false); return; }
    setEditorLoading(true);
    try {
      const token = await getAccessToken();
      const [result, categories, collections] = await Promise.all([
        api(`/admin/${kind}/${row.id}`, { token }),
        kind === "artworks" && !readOnly ? allOptions("categories", token) : Promise.resolve([]),
        kind === "artworks" && !readOnly ? allOptions("collections", token) : Promise.resolve([]),
      ]);
      if (editorRequest.current !== requestId) return;
      setValues(result.record);
      setOptions({ categories, collections: collections.filter(collection => collection.ownerId === result.record.artistId) });
    } catch (error) { if (editorRequest.current === requestId) setFormError(error.message); }
    finally { if (editorRequest.current === requestId) setEditorLoading(false); }
  }

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setFormError("");
    try {
      const token = await getAccessToken();
      let body, method = editor.id ? "PUT" : "POST";
      if (kind === "users") {
        method = editor.id ? "PATCH" : "POST";
        body = editor.id ? { username: values.username, bio: values.bio || "", role: values.role, accountStatus: values.accountStatus }
          : { username: values.username, walletAddress: values.walletAddress, role: values.role };
      } else if (kind === "artworks") {
        if (editor.id) {
          method = "PATCH";
          body = { title: values.title, description: values.description || "", categoryId: values.categoryId || null, collectionId: values.collectionId || null };
        } else {
          if (!values.image || values.image.size > 25 * 1024 * 1024) throw new Error("Chọn ảnh hợp lệ, tối đa 25 MB.");
          if (!/^\d{1,18}(\.\d{1,18})?$/.test(values.price) || Number(values.price) <= 0) throw new Error("Giá phải lớn hơn 0, tối đa 18 chữ số thập phân.");
          body = new FormData();
          body.append("image", values.image);
          body.append("title", values.title);
          body.append("description", values.description || "");
          body.append("price", values.price);
        }
      } else {
        body = { name: values.name, description: values.description || "", ...(kind === "categories" ? { slug: values.slug } : {}) };
      }
      await api(`/admin/${kind}${editor.id ? `/${editor.id}` : ""}`, { token, method, body });
      setEditor(null);
      reload(editor.id ? "Đã lưu thay đổi." : `Đã tạo ${meta.singular}.`);
    } catch (error) { setFormError(error.message); }
    finally { setBusy(false); }
  }

  function ask(row, restore = false) {
    setConfirmError("");
    const action = restore ? (kind === "users" ? "Mở khóa" : "Khôi phục") : kind === "users" ? "Khóa tài khoản" : kind === "artworks" ? "Lưu trữ" : "Xóa";
    const description = restore ? "Bản ghi sẽ hoạt động trở lại. Tài khoản được mở khóa cần đăng nhập lại."
      : kind === "users" ? "Thành viên sẽ không thể đăng nhập và các phiên hiện tại sẽ bị thu hồi. Tác phẩm và lịch sử giao dịch được giữ lại."
      : kind === "artworks" ? "Tác phẩm sẽ bị ẩn khỏi các trang công khai. NFT và lịch sử giao dịch được giữ lại; niêm yết trên blockchain vẫn có hiệu lực."
      : "Thao tác này không thể hoàn tác. Các tác phẩm liên quan được giữ lại và gỡ khỏi nhóm này.";
    setConfirmation({ row, restore, action, description });
  }

  async function confirm() {
    setBusy(true); setConfirmError("");
    try {
      const { row, restore } = confirmation;
      const token = await getAccessToken();
      await api(`/admin/${kind}/${row.id}${restore && kind === "artworks" ? "/restore" : ""}`, {
        token, method: restore ? (kind === "users" ? "PATCH" : "POST") : "DELETE",
        ...(restore && kind === "users" ? { body: { accountStatus: "ACTIVE" } } : {}),
      });
      reload("Đã cập nhật thành công."); setConfirmation(null);
    } catch (error) { setConfirmError(error.message); }
    finally { setBusy(false); }
  }

  const input = (name, props = {}) => <Input id={`admin-${name}`} name={name} value={values[name] ?? ""} onChange={event => update(name, event.target.value)} {...props} />;
  const text = (name, maxLength) => <Textarea id={`admin-${name}`} rows={4} maxLength={maxLength} value={values[name] ?? ""} onChange={event => update(name, event.target.value)} />;

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4"><div className="space-y-2"><p className="text-xs font-medium uppercase tracking-[.2em] text-indigo-400">Quản trị / {meta.title}</p><h1 className="text-3xl font-semibold tracking-tight">{meta.title}</h1><p className="text-sm text-muted-foreground">{meta.description}</p></div><Button onClick={() => openEditor()}><Plus />Tạo {meta.singular}</Button></div>
    {notice && <div role="status" className="flex items-center justify-between gap-3 rounded-lg border border-emerald-800 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">{notice}<Button size="sm" variant="ghost" aria-label="Đóng thông báo" onClick={() => setNotice("")}>×</Button></div>}
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <form className="flex w-full gap-2 sm:max-w-md" onSubmit={event => { event.preventDefault(); setQuery(value => ({ ...value, search: search.trim(), page: 1 })); }}><Input aria-label={`Tìm ${meta.singular}`} placeholder={`Tìm ${meta.singular}…`} value={search} onChange={event => setSearch(event.target.value)} maxLength={100} /><Button type="submit" variant="secondary" aria-label="Tìm kiếm"><Search /></Button></form>
        {meta.filters.length > 0 && <select aria-label="Lọc trạng thái" className={`${selectClass} sm:max-w-[210px]`} value={query.status} onChange={event => setQuery(value => ({ ...value, status: event.target.value, page: 1 }))}>{meta.filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}
      </div>
      {loading ? <div role="status" className="flex items-center justify-center gap-3 py-20 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Đang tải dữ liệu…</div> : error ? <div role="alert" className="space-y-4 p-10 text-center"><p className="text-sm text-red-300">{error}</p><div className="flex justify-center gap-3"><Button variant="outline" onClick={() => setRevision(value => value + 1)}>Thử lại</Button><Button asChild variant="ghost"><Link href={`/login?next=${encodeURIComponent(`/admin/${kind}`)}`}>Đăng nhập lại</Link></Button></div></div> : data.rows.length === 0 ? <div className="space-y-3 px-5 py-16 text-center"><p className="font-medium">Chưa có {meta.singular} phù hợp</p><p className="text-sm text-muted-foreground">Thay đổi bộ lọc hoặc tạo bản ghi mới để bắt đầu.</p><Button variant="outline" onClick={() => { setSearch(""); setQuery({ search: "", status: "all", page: 1 }); }}>Xóa bộ lọc</Button></div> : <Table className="min-w-[700px] [&_tr]:border-border"><TableHeader><TableRow><TableHead className="pl-5">{kind === "users" ? "Thành viên" : "Nội dung"}</TableHead><TableHead>{kind === "users" ? "Vai trò" : kind === "categories" ? "Slug" : "Tác giả / Chủ sở hữu"}</TableHead><TableHead>{kind === "artworks" || kind === "users" ? "Trạng thái" : "Số tác phẩm"}</TableHead><TableHead>Ngày tạo</TableHead><TableHead className="pr-5 text-right">Thao tác</TableHead></TableRow></TableHeader><TableBody>{data.rows.map(row => <TableRow key={row.id}>
        <TableCell className="max-w-[320px] py-4 pl-5"><div className="flex items-center gap-3">{kind === "artworks" && <img src={assetUrl(row.thumbnailUrl)} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />}<div className="min-w-0"><p className="truncate font-medium">{titleOf(row)}</p><p className="mt-1 max-w-[240px] truncate text-xs text-muted-foreground">{kind === "users" ? row.email || row.walletAddress || "Chưa liên kết danh tính" : kind === "artworks" ? row.category?.name || "Chưa phân loại" : row.description || "Chưa có mô tả"}</p></div></div></TableCell>
        <TableCell className="max-w-[200px] truncate">{kind === "users" ? <Badge variant={row.role === "ADMIN" ? "default" : "secondary"}>{row.role === "ADMIN" ? "Quản trị viên" : "Thành viên"}</Badge> : kind === "categories" ? row.slug : row.artist?.username || row.owner?.username || "Chưa đặt tên"}</TableCell>
        <TableCell>{kind === "users" ? <Badge variant={row.accountStatus === "ACTIVE" ? "secondary" : "destructive"}>{row.accountStatus === "ACTIVE" ? "Hoạt động" : "Đã khóa"}</Badge> : kind === "artworks" ? <div className="flex flex-col items-start gap-1"><Badge variant={row.archivedAt ? "outline" : "secondary"}>{row.archivedAt ? "Đã lưu trữ" : "Chưa lưu trữ"}</Badge><span className="text-xs text-muted-foreground">{artworkStatusLabel(row)}</span></div> : row._count?.artworks ?? 0}</TableCell>
        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{dateOf(row.createdAt)}</TableCell>
        <TableCell className="pr-4"><div className="flex justify-end gap-1"><Button size="icon" variant="ghost" aria-label={`Xem ${titleOf(row)}`} title="Xem chi tiết" onClick={() => openEditor(row, true)}><Eye /></Button><Button size="icon" variant="ghost" aria-label={`Sửa ${titleOf(row)}`} title="Chỉnh sửa" onClick={() => openEditor(row)}><Pencil /></Button>{(kind === "artworks" && row.archivedAt) || (kind === "users" && row.accountStatus !== "ACTIVE") ? <Button size="icon" variant="ghost" aria-label={`Khôi phục ${titleOf(row)}`} title="Khôi phục" onClick={() => ask(row, true)}><RotateCcw /></Button> : <Button size="icon" variant="ghost" className="text-red-300 hover:text-red-200" aria-label={`${kind === "users" ? "Khóa" : kind === "artworks" ? "Lưu trữ" : "Xóa"} ${titleOf(row)}`} title={row.id === user.id ? "Không thể tự khóa tài khoản" : "Khóa / Lưu trữ / Xóa"} disabled={kind === "users" && row.id === user.id} onClick={() => ask(row)}>{kind === "users" ? <LockKeyhole /> : kind === "artworks" ? <Archive /> : <Trash2 />}</Button>}</div></TableCell>
      </TableRow>)}</TableBody></Table>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 text-xs text-muted-foreground"><span>{data.total} {meta.singular} · Trang {query.page}/{data.pages}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={loading || query.page <= 1} onClick={() => setQuery(value => ({ ...value, page: value.page - 1 }))}><ChevronLeft />Trước</Button><Button size="sm" variant="outline" disabled={loading || query.page >= data.pages} onClick={() => setQuery(value => ({ ...value, page: value.page + 1 }))}>Sau<ChevronRight /></Button></div></div>
    </div>

    <Dialog open={!!editor} onOpenChange={open => { if (!open) closeEditor(); }}><DialogContent className={portalClass} onInteractOutside={event => { if (busy) event.preventDefault(); }} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
      <DialogHeader><DialogTitle>{editor?.readOnly ? "Chi tiết" : editor?.id ? "Chỉnh sửa" : "Tạo"} {meta.singular}</DialogTitle><DialogDescription>{kind === "artworks" ? "Thông tin hiển thị trên ArtMarket. Quyền sở hữu và metadata NFT được giữ nguyên." : "Kiểm tra thông tin trước khi lưu thay đổi."}</DialogDescription></DialogHeader>
      {editorLoading ? <p role="status" className="py-8 text-center text-sm text-muted-foreground">Đang tải thông tin…</p> : editor?.readOnly ? <div className="space-y-4">{formError ? <p role="alert" className="text-sm text-red-300">{formError}</p> : <>
        {kind === "artworks" && <img src={assetUrl(values.thumbnailUrl)} alt={values.title || "Tác phẩm"} className="max-h-64 w-full rounded-lg object-contain" />}
        <dl className="space-y-3 text-sm">{[["Tên", titleOf(values)], ["ID", values.id], ["Ngày tạo", values.createdAt && dateOf(values.createdAt)], ...(kind === "users" ? [["Email", values.email], ["Ví", values.walletAddress], ["Vai trò", values.role], ["Trạng thái", values.accountStatus], ["Giới thiệu", values.bio]] : kind === "artworks" ? [["Tác giả", values.artist?.username], ["Danh mục", values.category?.name], ["Bộ sưu tập", values.collection?.name], ["Token", values.tokenId], ["Giá (ETH)", values.tokenId ? values.price : null], ["Trạng thái", artworkStatusLabel(values)], ["Lưu trữ", values.archivedAt ? dateOf(values.archivedAt) : "Chưa lưu trữ"], ["Mô tả", values.description]] : [["Slug / Chủ sở hữu", values.slug || values.owner?.username], ["Mô tả", values.description]])].map(([label, value]) => <div key={label} className="grid grid-cols-[110px_minmax(0,1fr)] gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="break-words whitespace-pre-wrap">{value ?? "—"}</dd></div>)}</dl>
        <Button className="w-full" onClick={() => openEditor(values)}>Chỉnh sửa</Button>
      </>}</div> : <form onSubmit={save} className="space-y-4">
        <fieldset disabled={busy || (Boolean(editor?.id) && !values.id)} className="min-w-0 space-y-4">
          {(kind === "categories" || kind === "collections") && <><Field id="admin-name" label="Tên *">{input("name", { required: true, minLength: kind === "categories" ? 2 : 3, maxLength: 80 })}</Field>{kind === "categories" && <Field id="admin-slug" label="Slug *" hint="Chữ thường không dấu, số và dấu gạch ngang. Ví dụ: tranh-son-dau.">{input("slug", { required: true, minLength: 2, maxLength: 80, pattern: "[a-z0-9]+(-[a-z0-9]+)*" })}</Field>}<Field id="admin-description" label="Mô tả">{text("description", 500)}</Field>{kind === "collections" && !editor?.id && <p className="text-xs text-muted-foreground">Bộ sưu tập mới thuộc tài khoản của bạn. Gán tác phẩm trong mục Tác phẩm.</p>}</>}
          {kind === "users" && <><Field id="admin-username" label="Tên hiển thị *">{input("username", { required: true, minLength: 3, maxLength: 40 })}</Field>{!editor?.id && <Field id="admin-walletAddress" label="Địa chỉ ví Ethereum *" hint="Tài khoản mới đăng nhập bằng chữ ký MetaMask của ví này. Người dùng có thể liên kết email sau khi đăng nhập.">{input("walletAddress", { required: true, pattern: "0x[a-fA-F0-9]{40}", placeholder: "0x…", maxLength: 42 })}</Field>}<Field id="admin-role" label="Vai trò"><select id="admin-role" className={selectClass} value={values.role} disabled={editor?.id === user.id} onChange={event => update("role", event.target.value)}><option value="USER">Thành viên</option><option value="ADMIN">Quản trị viên</option></select></Field>{editor?.id && <><Field id="admin-accountStatus" label="Trạng thái"><select id="admin-accountStatus" className={selectClass} value={values.accountStatus} disabled={editor.id === user.id} onChange={event => update("accountStatus", event.target.value)}><option value="ACTIVE">Hoạt động</option><option value="DISABLED">Đã khóa</option></select></Field><Field id="admin-bio" label="Giới thiệu">{text("bio", 250)}</Field><p className="text-xs text-muted-foreground">Đổi quyền hoặc trạng thái sẽ thu hồi phiên đăng nhập của tài khoản. Không thể tự khóa hoặc tự hạ quyền.</p></>}</>}
          {kind === "artworks" && <><Field id="admin-title" label="Tiêu đề *">{input("title", { required: true, maxLength: 120 })}</Field><Field id="admin-description" label="Mô tả">{text("description", 2000)}</Field>{editor?.id ? <><Field id="admin-categoryId" label="Danh mục"><select id="admin-categoryId" className={selectClass} value={values.categoryId || ""} onChange={event => update("categoryId", event.target.value)}><option value="">Chưa phân loại</option>{options.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field id="admin-collectionId" label="Bộ sưu tập" hint="Chỉ hiển thị bộ sưu tập thuộc tác giả."><select id="admin-collectionId" className={selectClass} value={values.collectionId || ""} onChange={event => update("collectionId", event.target.value)}><option value="">Không thuộc bộ sưu tập</option>{options.collections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field></> : <><Field id="admin-image" label="Ảnh tác phẩm *" hint="JPG, PNG, WEBP hoặc GIF. Tối đa 25 MB."><Input id="admin-image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" required onChange={event => update("image", event.target.files?.[0])} /></Field><Field id="admin-price" label="Giá dự kiến (ETH) *">{input("price", { required: true, inputMode: "decimal", maxLength: 37 })}</Field><p className="text-xs leading-relaxed text-muted-foreground">Tác phẩm mới thuộc tài khoản của bạn và ở trạng thái chờ mint. Bạn cần liên kết ví trước khi tạo.</p>{!user.walletAddress && <Link href="/profile/wallet" className="block text-sm text-indigo-300 underline">Liên kết ví MetaMask</Link>}</>}</>}
        </fieldset>
        {formError && <p role="alert" className="rounded-lg bg-red-950/40 p-3 text-sm text-red-200">{formError}</p>}
        <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" disabled={busy} onClick={closeEditor}>Hủy</Button><Button type="submit" disabled={busy || (Boolean(editor?.id) && !values.id) || (kind === "artworks" && !editor?.id && !user.walletAddress)}>{busy && <Loader2 className="animate-spin" />}{busy ? "Đang lưu…" : "Lưu thay đổi"}</Button></div>
      </form>}
    </DialogContent></Dialog>

    <AlertDialog open={!!confirmation} onOpenChange={open => { if (!open && !busy) setConfirmation(null); }}><AlertDialogContent className={portalClass}><AlertDialogHeader><AlertDialogTitle>{confirmation?.action} “{confirmation && titleOf(confirmation.row)}”?</AlertDialogTitle><AlertDialogDescription>{confirmation?.description}</AlertDialogDescription></AlertDialogHeader>{confirmError && <p role="alert" className="text-sm text-red-300">{confirmError}</p>}<AlertDialogFooter><AlertDialogCancel disabled={busy}>Hủy</AlertDialogCancel><Button variant={confirmation?.restore ? "default" : "destructive"} disabled={busy} onClick={confirm}>{busy && <Loader2 className="animate-spin" />}{busy ? "Đang xử lý…" : confirmation?.action}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
