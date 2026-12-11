"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { linkFirebaseIdentity } from "../../app/actions/auth";
import { firebaseAuth, registerWithEmail, loginWithEmail, loginWithFacebook, linkFacebook, linkEmail, resendVerification, refreshVerifiedUser, changePassword, firebaseError } from "../utils/firebaseAuth";

export default function ProfileSecurity({ user }) {
  const router = useRouter();
  const { refresh, signOut } = useAuth();
  const [email, setEmail] = useState(user.email || "");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function run(action) {
    setBusy(true); setError(""); setFeedback("");
    try { await action(); }
    catch (cause) { setError(firebaseError(cause)); }
    finally { setBusy(false); }
  }
  async function finishLink(firebaseUser) {
    const result = await linkFirebaseIdentity(await firebaseUser.getIdToken(true));
    if (!result.success) throw new Error(result.error);
    await refresh();
    setFeedback("Đã liên kết danh tính Firebase.");
  }
  async function emailLink() {
    if (!/^[^@]+@[^@]+\.[^@]+$/.test(email) || password.length < 8) throw new Error("Nhập email và mật khẩu Firebase hợp lệ.");
    let firebaseUser = firebaseAuth().currentUser;
    if (firebaseUser && user.firebaseUid && firebaseUser.uid !== user.firebaseUid) throw new Error("Danh tính Firebase hiện tại không khớp tài khoản KRYPT.");
    if (user.firebaseUid && !firebaseUser) throw new Error("Hãy đăng nhập lại bằng phương thức Firebase đã liên kết trước khi thêm email.");
    if (user.firebaseUid && firebaseUser && !user.firebaseEmailEnabled) {
      firebaseUser = await linkEmail(email, password);
      setFeedback("Đã gửi email xác thực. Hãy mở liên kết rồi quay lại đây.");
      return;
    }
    if (!firebaseUser) {
      try { firebaseUser = await loginWithEmail(email, password); }
      catch (cause) {
        if (!["auth/invalid-credential", "auth/user-not-found"].includes(cause.code)) throw cause;
        firebaseUser = await registerWithEmail(email, password);
        setFeedback("Đã gửi email xác thực. Hãy mở liên kết rồi quay lại đây.");
        return;
      }
    }
    await firebaseUser.reload();
    firebaseUser = firebaseAuth().currentUser;
    if (!firebaseUser.emailVerified) { await resendVerification(); setFeedback("Đã gửi email xác thực. Hãy mở liên kết rồi quay lại đây."); return; }
    await finishLink(firebaseUser);
  }
  async function facebookLink() {
    const current = firebaseAuth().currentUser;
    if (current && user.firebaseUid && current.uid !== user.firebaseUid) throw new Error("Danh tính Firebase hiện tại không khớp tài khoản KRYPT.");
    const firebaseUser = current && user.firebaseUid ? await linkFacebook() : await loginWithFacebook();
    await finishLink(firebaseUser);
  }

  return <div className="profile-security">
    <section className="profile-card"><h2>Phương thức đăng nhập</h2>
      <p>Email: {user.firebaseEmailEnabled && user.emailVerifiedAt ? `Đã liên kết (${user.email})` : user.legacyEmail ? "Tài khoản cũ, cần chuyển sang Firebase" : "Chưa liên kết"}</p>
      <p>MetaMask: {user.walletAddress ? "Đã liên kết" : "Chưa liên kết"}</p>
      <p>Facebook: {user.facebookLinkedAt ? "Đã liên kết" : "Chưa liên kết"}</p>
      <p>KRYPT không cho gỡ phương thức đăng nhập cuối cùng.</p>
    </section>
    {(!user.firebaseEmailEnabled || !user.emailVerifiedAt) && <section className="profile-card"><h2>Liên kết email Firebase</h2>
      <p>Đăng nhập hoặc tạo danh tính Firebase bằng email. Sau khi xác thực email, tài khoản sẽ được liên kết với hồ sơ KRYPT này.</p>
      <form className="profile-edit-fields" onSubmit={event => { event.preventDefault(); run(emailLink); }}>
        <label htmlFor="security-email">Địa chỉ email</label><input id="security-email" type="email" value={email} onChange={event => setEmail(event.target.value)} required />
        <label htmlFor="security-password">Mật khẩu Firebase</label><input id="security-password" type="password" value={password} onChange={event => setPassword(event.target.value)} minLength={8} required />
        <button className="button primary" disabled={busy}>Xác minh và liên kết email</button>
      </form>
      <button className="button secondary" type="button" disabled={busy} onClick={() => run(async () => { const verified = await refreshVerifiedUser(); if (!verified.emailVerified) throw new Error("Email chưa được xác thực."); const firebaseUser = await loginWithEmail(email, password); await finishLink(firebaseUser); })}>Tôi đã xác thực email</button>
    </section>}
    {user.firebaseEmailEnabled && <section className="profile-card"><h2>Đổi mật khẩu Firebase</h2>
      <form className="profile-edit-fields" onSubmit={event => { event.preventDefault(); run(async () => { if (newPassword.length < 8 || !/[a-z]/i.test(newPassword) || !/\d/.test(newPassword) || !/[^\p{L}\p{N}]/u.test(newPassword)) throw new Error("Mật khẩu cần 8 ký tự, gồm chữ, số và ký tự đặc biệt."); await changePassword(currentPassword, newPassword); setFeedback("Đã đổi mật khẩu Firebase."); }); }}>
        <label htmlFor="current-password">Mật khẩu hiện tại</label><input id="current-password" type="password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} required />
        <label htmlFor="new-password">Mật khẩu mới</label><input id="new-password" type="password" value={newPassword} onChange={event => setNewPassword(event.target.value)} required />
        <button className="button primary" disabled={busy}>Lưu mật khẩu</button>
      </form>
    </section>}
    {!user.facebookLinkedAt && <section className="profile-card"><h2>Liên kết Facebook</h2><p>Facebook sẽ yêu cầu bạn xác nhận. Danh tính đã thuộc tài khoản khác sẽ bị từ chối.</p><button className="button secondary" type="button" disabled={busy} onClick={() => run(facebookLink)}>Liên kết Facebook</button></section>}
    {error && <p className="auth-error" role="alert">{error}</p>}{feedback && <p className="auth-success" role="status">{feedback}</p>}
    <button className="button secondary" type="button" disabled={busy} onClick={() => run(async () => { await signOut(); router.push("/"); })}>Đăng xuất</button>
  </div>;
}
