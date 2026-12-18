"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FiCheckCircle, FiCopy } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import { useMarketplace, useWalletBalance } from "../hooks";
import { api } from "../utils/api";
import ProfileSecurity from "./ProfileSecurity";
import MetaMaskMark from "./MetaMaskMark";
import { configuredChainId, networkName } from "../utils/network";
import AvatarPicker from "./AvatarPicker";

const personalSchema = z.object({ username: z.string().trim().min(3, "Tên cần ít nhất 3 ký tự.").max(40), bio: z.string().trim().max(250), avatarUrl: z.union([z.literal(""), z.string().url("URL ảnh không hợp lệ.")]) });
const emailSchema = z.object({ email: z.string().trim().email("Email không hợp lệ.") });
const passwordSchema = z.object({ currentPassword: z.string(), password: z.string().min(8, "Cần ít nhất 8 ký tự.").regex(/[a-z]/i, "Cần có chữ cái.").regex(/\d/, "Cần có chữ số."), confirm: z.string() })
  .refine(data => data.password === data.confirm, { path: ["confirm"], message: "Mật khẩu xác nhận chưa khớp." });
const tabs = [["overview", "/profile", "Tổng quan"], ["personal", "/profile/personal", "Thông tin cá nhân"], ["wallet", "/profile/wallet", "Ví Blockchain"], ["security", "/profile/security", "Bảo mật"]];

function ProfileCard({ children, title }) { return <section className="profile-card"><h2>{title}</h2>{children}</section>; }

function PersonalAvatarPreview({ src, initials, name, pending, changed }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return <aside className="profile-portrait" aria-label="Xem trước ảnh đại diện">
    <span className="section-index">KRYPT / PROFILE</span>
    <div className="profile-portrait-frame">{src && !failed ? <img src={src} alt="Xem trước ảnh đại diện" onError={() => setFailed(true)} /> : <span aria-hidden="true">{initials}</span>}</div>
    <div className="profile-portrait-caption"><span>{failed && src ? "Không tải được ảnh xem trước" : pending ? "Đang tải ảnh lên…" : changed ? "Xem trước ảnh mới" : "Ảnh đại diện hiện tại"}</span><strong>{name}</strong><p>Ảnh này sẽ xuất hiện trên hồ sơ và cạnh tác phẩm của bạn.</p></div>
  </aside>;
}

export default function ProfileHub({ mode }) {
  const router = useRouter();
  const { user, status, getAccessToken, signOut, refresh } = useAuth();
  const { currentAccount, chainId, connectWallet, linkWallet, unlinkWallet, updateProfile } = useMarketplace();
  const { balance } = useWalletBalance(user?.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase() ? currentAccount : "", chainId, user?.walletAddress);
  const [counts, setCounts] = useState(null);
  const [collections, setCollections] = useState([]);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [avatarLocalPreview, setAvatarLocalPreview] = useState(null);
  const [loadError, setLoadError] = useState("");
  const personal = useForm({ resolver: zodResolver(personalSchema), defaultValues: { username: "", bio: "", avatarUrl: "" } });
  const avatarValue = personal.watch("avatarUrl");
  const previewName = personal.watch("username");
  const emailForm = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: "" } });
  const passwordForm = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { currentPassword: "", password: "", confirm: "" } });

  useEffect(() => {
    if (user) personal.reset({ username: user.username || "", bio: user.bio || "", avatarUrl: user.avatarUrl || "" }, { keepDirtyValues: true });
  }, [user, personal.reset]);
  useEffect(() => { if (user?.email) emailForm.setValue("email", user.email); }, [user?.email, emailForm.setValue]);
  useEffect(() => {
    if (status !== "authenticated") return;
    let active = true;
    getAccessToken().then(token => api("/users/me", { token })).then(data => { if (active) setCounts(data.counts); })
      .catch(error => { if (active) setLoadError(error.message); });
    return () => { active = false; };
  }, [status, getAccessToken]);
  useEffect(() => {
    if (mode !== "collections" || status !== "authenticated") return;
    let active = true;
    getAccessToken().then(token => api("/collections/mine", { token })).then(data => { if (active) setCollections(data.collections || []); }).catch(error => { if (active) setLoadError(error.message); });
    return () => { active = false; };
  }, [mode, status, getAccessToken]);

  async function act(task) {
    setBusy(true); setFeedback("");
    try { await task(); }
    catch (error) { setFeedback(error.message || "Không thể hoàn tất. Hãy thử lại."); }
    finally { setBusy(false); }
  }

  if (status === "loading") return <main className="profile-state">Đang tải hồ sơ…</main>;
  if (!user) return <main className="profile-state"><h1>Hãy đăng nhập để xem hồ sơ.</h1><Link className="button primary" href="/login?next=%2Fprofile">Đăng nhập</Link></main>;
  const initials = (user.username || user.email || "K").split(" ").map(word => word[0]).slice(0, 2).join("").toUpperCase();
  const connected = Boolean(user.walletAddress && currentAccount?.toLowerCase() === user.walletAddress.toLowerCase());

  return <main>
    <div className="profile-banner"><span className="profile-avatar">{user.avatarUrl ? <img src={user.avatarUrl} alt="Ảnh đại diện" referrerPolicy="no-referrer" /> : initials}</span><div><h1>{user.username || "Thành viên KRYPT"}</h1><p>Thành viên KRYPT · tham gia {new Date(user.createdAt).toLocaleDateString("vi-VN")}</p><small>{user.emailVerifiedAt ? "✓ Email đã xác thực" : user.email ? "Email chưa xác thực" : "Chưa thêm email"}</small></div><Link href="/profile/personal" className="button secondary">Chỉnh sửa</Link></div>
    <nav className="profile-tabs" aria-label="Mục hồ sơ">{tabs.map(([key, href, label]) => <Link key={key} href={href} aria-current={mode === key ? "page" : undefined}>{label}</Link>)}</nav>
    {loadError && <p className="auth-error" role="alert">{loadError}</p>}
    {mode === "overview" && <><div className="profile-stats"><div><span>NFT sở hữu</span><strong>{counts?.owned ?? "—"}</strong></div><div><span>NFT đã tạo</span><strong>{counts?.created ?? "—"}</strong></div><div><span>Bộ sưu tập</span><strong>{counts?.collections ?? "—"}</strong></div></div><ProfileCard title="Ví Blockchain">{user.walletAddress ? <><div className="profile-wallet-line"><MetaMaskMark /><span>{user.walletAddress}</span>{balance && <strong>{balance} ETH</strong>}</div><p className="profile-positive"><FiCheckCircle /> Quyền sở hữu ví đã được xác minh.</p><Link className="button secondary" href="/profile/wallet">Quản lý ví</Link></> : <><p>Liên kết MetaMask để tạo NFT, mua bán tác phẩm và quản lý tài sản kỹ thuật số của bạn.</p><Link className="button primary full" href="/profile/wallet">Liên kết MetaMask</Link></>}</ProfileCard></>}
    {mode === "personal" && <ProfileCard title="Thông tin cá nhân"><div className="profile-personal-layout"><form className="profile-edit-fields" onSubmit={personal.handleSubmit(values => act(async () => { await updateProfile(values); setFeedback("Đã lưu thông tin cá nhân."); }))} noValidate>
      <p className="profile-form-intro">Chỉnh sửa thông tin để mọi người nhận ra bạn và tác phẩm của bạn.</p>
      <label htmlFor="profile-name">Tên hiển thị</label><input id="profile-name" {...personal.register("username")} />{personal.formState.errors.username && <p className="field-error">{personal.formState.errors.username.message}</p>}
      <label htmlFor="profile-bio">Giới thiệu</label><textarea id="profile-bio" rows={4} {...personal.register("bio")} />{personal.formState.errors.bio && <p className="field-error">{personal.formState.errors.bio.message}</p>}
      <label htmlFor="profile-avatar-url">URL ảnh đại diện</label><input id="profile-avatar-url" type="url" placeholder="https://…" {...personal.register("avatarUrl")} />
      <AvatarPicker value={avatarValue} onChange={url => personal.setValue("avatarUrl", url, { shouldDirty: true, shouldValidate: true })} onPreview={setAvatarLocalPreview} />
      {personal.formState.errors.avatarUrl && <p className="field-error">{personal.formState.errors.avatarUrl.message}</p>}
      <p>Email: {user.email || "Chưa thêm"} · <Link href="/profile/security">Quản lý email</Link></p><button className="button primary" disabled={busy}>Lưu thay đổi</button>
    </form><PersonalAvatarPreview src={avatarLocalPreview || avatarValue} initials={initials} name={previewName || user.username || "Thành viên KRYPT"} pending={Boolean(avatarLocalPreview)} changed={avatarValue !== (user.avatarUrl || "")} /></div></ProfileCard>}
    {mode === "wallet" && <ProfileCard title="Ví Blockchain">{user.walletAddress ? <><div className="profile-wallet-line"><MetaMaskMark /><span>{user.walletAddress}</span><button type="button" onClick={() => navigator.clipboard.writeText(user.walletAddress)} aria-label="Sao chép địa chỉ ví"><FiCopy /></button></div><p>Trạng thái: {connected ? "Đã kết nối đúng ví" : "Chưa kết nối đúng ví trong trình duyệt"}</p><p>Mạng: {chainId === configuredChainId ? networkName : chainId ? `Chain ID ${chainId}` : "Chưa xác định"}</p><p>Số dư: {connected && balance ? `${balance} ETH` : "Chưa thể truy vấn"}</p><p className="profile-positive"><FiCheckCircle /> Quyền sở hữu ví đã được xác minh bằng chữ ký.</p>{!connected && <button type="button" className="button secondary" onClick={connectWallet}>Kết nối MetaMask</button>}<small>Gỡ liên kết chỉ đổi ví dùng trên KRYPT; NFT trên blockchain vẫn thuộc ví cũ.</small></> : <><p>Liên kết MetaMask để tạo NFT, mua bán tác phẩm và quản lý tài sản kỹ thuật số của bạn.</p><button type="button" className="button primary full" disabled={busy} onClick={() => act(async () => { await linkWallet(); setFeedback("Đã liên kết MetaMask thành công."); const next = new URLSearchParams(window.location.search).get("next"); if (next?.startsWith("/") && !next.startsWith("//") && !next.includes("\\")) router.push(next); })}><MetaMaskMark /> Liên kết MetaMask</button><small>KRYPT không lưu private key hoặc cụm từ khôi phục ví.</small></>}</ProfileCard>}
    {mode === "wallet" && user.walletAddress && <ProfileCard title="Gỡ liên kết ví"><p>Chỉ gỡ địa chỉ ví khỏi hồ sơ KRYPT. NFT và giao dịch trên blockchain vẫn thuộc ví cũ.</p><button type="button" className="button secondary" disabled={busy} onClick={() => act(async () => { if (!window.confirm("Gỡ ví khỏi hồ sơ? NFT trên blockchain vẫn thuộc ví cũ. Bạn cần đăng nhập bằng email để tiếp tục dùng tài khoản này.")) return; await unlinkWallet(); setFeedback("Đã gỡ liên kết ví. Bạn có thể liên kết ví MetaMask khác."); })}>Gỡ liên kết ví</button></ProfileCard>}
    {mode === "security" && <ProfileSecurity user={user} />}
    {mode === "collections" && <ProfileCard title="Bộ sưu tập của tôi">{collections.length ? <div className="simple-artwork-list">{collections.map(item => <Link href={`/collections/${item.id}`} key={item.id}><span>{item.name}</span><span>{item._count?.artworks || 0} tác phẩm</span></Link>)}</div> : <p>Bạn chưa có bộ sưu tập nào.</p>}</ProfileCard>}
    {feedback && <p className={feedback.startsWith("Đã") ? "auth-success" : "auth-error"} role="status">{feedback}</p>}
  </main>;
}
