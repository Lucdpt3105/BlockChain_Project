"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { completeEmailVerification } from "../../app/actions/auth";
import { applyEmailVerification, finishIdentityVerification, linkPendingSocialCredential, isIdentityVerificationLink, savedVerificationEmail, sendIdentityVerification, resendVerification, refreshVerifiedUser, firebaseError } from "../utils/firebaseAuth";
import { useAuth } from "../context/AuthContext";
import AuthShell from "./AuthShell";

export default function EmailVerificationForm() {
  const router = useRouter();
  const { acceptSession, signInFirebase } = useAuth();
  const started = useRef(false);
  const verifiedUser = useRef(null);
  const [email, setEmail] = useState("");
  const [ticket, setTicket] = useState("");
  const [actionLink, setActionLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function verify(address, verificationTicket) {
    setBusy(true); setError("");
    try {
      const user = verifiedUser.current || await finishIdentityVerification(address);
      verifiedUser.current = user;
      const result = await completeEmailVerification({ ticket: verificationTicket, idToken: await user.getIdToken(true) });
      if (!result.success) throw new Error(result.error);
      acceptSession(result);
      try { await linkPendingSocialCredential(user); }
      catch { setError("Đã đăng nhập, nhưng chưa liên kết được Facebook. Bạn có thể tiếp tục vào hồ sơ và thử liên kết lại."); return; }
      router.replace("/profile");
    } catch (cause) { setError(firebaseError(cause)); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const query = new URLSearchParams(window.location.search);
    let verificationTicket = query.get("ticket") || "";
    // Firebase's action handler carries application state inside continueUrl.
    if (!verificationTicket && query.get("continueUrl")) {
      try {
        const continuation = new URL(query.get("continueUrl"));
        if (continuation.origin === window.location.origin && continuation.pathname === "/verify-email") verificationTicket = continuation.searchParams.get("ticket") || "";
      } catch { /* Malformed continuation is not a verification ticket. */ }
    }
    setTicket(verificationTicket);
    const address = savedVerificationEmail();
    setEmail(query.get("email") || address);
    try {
      if (isIdentityVerificationLink()) {
        setActionLink(true);
        setEmail(address);
        if (!verificationTicket) { setError("Liên kết thiếu mã xác thực tài khoản. Hãy đăng nhập để gửi lại."); return; }
        if (address) void verify(address, verificationTicket);
      } else if (query.get("mode") === "verifyEmail" && query.get("oobCode")) {
        setBusy(true);
        applyEmailVerification(query.get("oobCode"))
          .then(async verifiedEmail => {
            try {
              const user = await refreshVerifiedUser();
              if (!verifiedEmail || user.email?.toLowerCase() !== verifiedEmail) throw new Error("Email khác phiên hiện tại.");
              await signInFirebase(user, "login", undefined, true);
              router.replace("/profile");
            } catch {
              setFeedback("Email đã xác thực. Hãy đăng nhập trên thiết bị này để tiếp tục.");
            }
          })
          .catch(cause => setError(firebaseError(cause)))
          .finally(() => setBusy(false));
      } else if (query.get("mode") === "resetPassword" && query.get("oobCode")) {
        router.replace(`/reset-password?oobCode=${encodeURIComponent(query.get("oobCode"))}`);
      }
    } catch (cause) { setError(firebaseError(cause)); }
  }, [router, signInFirebase]);

  async function resend(event) {
    event.preventDefault(); setBusy(true); setError(""); setFeedback("");
    try {
      if (ticket) await sendIdentityVerification(email, ticket);
      else await resendVerification();
      setFeedback("Đã gửi lại liên kết. Hãy kiểm tra hộp thư và thư rác.");
    } catch (cause) { setError(firebaseError(cause)); }
    finally { setBusy(false); }
  }

  return <AuthShell>
    <div className="auth-form-heading"><h1>Xác thực email.</h1><p>{actionLink ? "Xác nhận email để hoàn tất tạo hoặc liên kết tài khoản và đăng nhập." : "Mở liên kết trong hộp thư để xác thực và vào tài khoản."}</p></div>
    <form className="auth-fields" onSubmit={event => { if (actionLink) { event.preventDefault(); verify(email, ticket); } else resend(event); }}>
      {(ticket || actionLink) && <div><label htmlFor="verification-email">Email nhận liên kết</label><input id="verification-email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /><p className="auth-hint">Nếu mở liên kết trên thiết bị khác, hãy nhập đúng email đã dùng đăng ký.</p></div>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      {feedback && <p className="auth-success" role="status">{feedback}</p>}
      <button className="auth-submit" disabled={busy}>{busy ? "Đang xử lý…" : actionLink ? "Xác thực email" : "Gửi lại email xác thực"}</button>
    </form>
    {error.startsWith("Đã đăng nhập") && <p className="auth-switch"><Link href="/profile">Tiếp tục vào hồ sơ →</Link></p>}
    <p className="auth-switch"><Link href="/login">← Quay lại đăng nhập</Link></p>
  </AuthShell>;
}
