"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "../context/AuthContext";
import { useMarketplace } from "../hooks";
import { firebaseAuth, registerWithEmail, loginWithEmail, loginWithSocial, loginWithDiscordToken, sendIdentityVerification, resendVerification, firebaseError } from "../utils/firebaseAuth";
import { prepareEmailVerification, consumeDiscordToken } from "../../app/actions/auth";
import { FaDiscord, FaFacebook } from "react-icons/fa";
import { FcGoogle } from "react-icons/fc";
import AuthShell from "./AuthShell";
import MetaMaskMark from "./MetaMaskMark";

const email = z.string().trim().email("Email không hợp lệ.").max(254);
const password = z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự.").max(128)
  .regex(/[a-z]/i, "Mật khẩu cần có chữ cái.").regex(/\d/, "Mật khẩu cần có chữ số.")
  .regex(/[^\p{L}\p{N}]/u, "Mật khẩu cần có ký tự đặc biệt.");
const loginSchema = z.object({ email, password: z.string().min(1, "Hãy nhập mật khẩu."), remember: z.boolean() });
const registerSchema = z.object({
  username: z.string().trim().min(3, "Tên cần ít nhất 3 ký tự.").max(40),
  email, password, confirmPassword: z.string(),
  accepted: z.literal(true, { error: "Bạn cần đồng ý điều khoản để tiếp tục." }),
}).refine(values => values.password === values.confirmPassword, { path: ["confirmPassword"], message: "Mật khẩu xác nhận chưa khớp." });

function destination() {
  const value = new URLSearchParams(window.location.search).get("next");
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/profile";
  return value;
}

export default function WalletAuthForm({ mode }) {
  const router = useRouter();
  const { signInFirebase, signInLegacy } = useAuth();
  const { signInWithWallet } = useMarketplace();
  const registerMode = mode === "register";
  const [emailError, setEmailError] = useState("");
  const [walletError, setWalletError] = useState("");
  const [pendingWallet, setPendingWallet] = useState(false);
  const [walletEmail, setWalletEmail] = useState("");
  const [verified, setVerified] = useState(false);
  const discordStarted = useRef(false);
  const [busy, setBusy] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const { register, handleSubmit, getValues, watch, formState: { errors } } = useForm({
    resolver: zodResolver(registerMode ? registerSchema : loginSchema),
    defaultValues: { username: "", email: "", password: "", confirmPassword: "", accepted: false, remember: false },
  });
  const enteredPassword = watch("password") || "";
  const strength = [enteredPassword.length >= 8, /[a-z]/i.test(enteredPassword), /\d/.test(enteredPassword), /[^\p{L}\p{N}]/u.test(enteredPassword)].filter(Boolean).length;
  useEffect(() => { setEmailError(""); setWalletError(""); setPendingWallet(false); }, [mode]);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setVerified(query.get("verified") === "1");
    const discordErrors = {
      discord_unavailable: "Discord chưa được cấu hình hoặc máy chủ đang bận.",
      discord_cancelled: "Phiên Discord đã bị hủy hoặc hết hạn. Hãy thử lại.",
      discord_failed: "Không thể đăng nhập Discord. Hãy kiểm tra email đã xác thực trên Discord rồi thử lại.",
      social_link_failed: "Email đã xác thực nhưng liên kết mạng xã hội chưa hoàn tất. Hãy thử lại nút đăng nhập mạng xã hội.",
    };
    if (discordErrors[query.get("authError")]) setWalletError(discordErrors[query.get("authError")]);
    if (query.get("discord") !== "complete" || discordStarted.current) return;
    discordStarted.current = true;
    setBusy("discord");
    (async () => {
      try {
        const token = await consumeDiscordToken();
        if (!token) throw new Error("Phiên Discord đã hết hạn. Hãy thử lại.");
        const user = await loginWithDiscordToken(token);
        await signInFirebase(user, "login", undefined, false);
        router.replace(destination());
      } catch (error) {
        try { if (!await verificationRequired(error)) setWalletError(firebaseError(error)); }
        catch (cause) { setWalletError(firebaseError(cause)); }
      } finally { setBusy(""); }
    })();
  }, [router, signInFirebase]);

  async function verificationRequired(error) {
    let pending = error;
    if (error.requiresEmailLink) {
      pending = await prepareEmailVerification(error.email);
      if (!pending.requiresEmailVerification) throw new Error(pending.error || "Không thể gửi email xác thực.");
    }
    if (!pending.requiresEmailVerification) return false;
    await sendIdentityVerification(pending.email, pending.ticket);
    router.push(`/verify-email?email=${encodeURIComponent(pending.email)}&ticket=${encodeURIComponent(pending.ticket)}`);
    return true;
  }

  async function useSocial(provider) {
    setBusy(provider); setWalletError("");
    try {
      if (provider === "discord") { window.location.assign("/auth/discord/start"); return; }
      const user = await loginWithSocial(provider);
      await signInFirebase(user, "login", undefined, getValues("remember"));
      router.push(destination());
    } catch (error) {
      try { if (!await verificationRequired(error)) setWalletError(firebaseError(error)); }
      catch (cause) { setWalletError(firebaseError(cause)); }
    } finally { setBusy(""); }
  }

  async function submit(values) {
    setBusy("email"); setEmailError("");
    try {
      if (registerMode) {
        await registerWithEmail(values.email, values.password, values.username, false);
        const pending = await prepareEmailVerification(values.email);
        if (!pending.requiresEmailVerification) throw new Error(pending.error || "Không thể gửi email xác thực.");
        await sendIdentityVerification(pending.email, pending.ticket);
        router.push(`/verify-email?email=${encodeURIComponent(pending.email)}&ticket=${encodeURIComponent(pending.ticket)}`);
      } else {
        const user = await loginWithEmail(values.email, values.password);
        await user.reload();
        if (!firebaseAuth().currentUser.emailVerified) {
          await resendVerification();
          router.push(`/verify-email?email=${encodeURIComponent(values.email)}`);
          return;
        }
        await signInFirebase(firebaseAuth().currentUser, "login", undefined, values.remember);
        router.push(destination());
      }
    } catch (error) {
      try { if (!await verificationRequired(error)) setEmailError(firebaseError(error)); }
      catch (cause) { setEmailError(firebaseError(cause)); }
    }
    finally { setBusy(""); }
  }

  async function useWallet() {
    setBusy("wallet"); setWalletError(""); setPendingWallet(false);
    try {
      const suppliedEmail = walletEmail || getValues("email");
      if (suppliedEmail && !email.safeParse(suppliedEmail).success) throw new Error("Hãy nhập email hợp lệ để xác thực tài khoản ví.");
      await signInWithWallet(mode, getValues("username").trim() || "Nghệ sĩ KRYPT", suppliedEmail || undefined);
      router.push(destination());
    } catch (error) {
      if (error.requiresEmail) setPendingWallet(true);
      try { if (!await verificationRequired(error)) setWalletError(firebaseError(error)); }
      catch (cause) { setWalletError(firebaseError(cause)); }
    } finally { setBusy(""); }
  }

  return <AuthShell variant={mode}>
    <div className="auth-form-heading"><h1>{registerMode ? "Tạo tài khoản." : "Chào mừng trở lại."}</h1><p>{registerMode ? "Bắt đầu hành trình của bạn cùng KRYPT." : "Đăng nhập để tiếp tục hành trình sáng tạo."}</p></div>
    {verified && <p className="auth-success" role="status">Email đã được xác thực. Hãy đăng nhập để tiếp tục.</p>}
    <form onSubmit={handleSubmit(submit)} noValidate className="auth-fields">
      {registerMode && <div><label htmlFor="auth-username">Tên hiển thị</label><input id="auth-username" placeholder="Tên của bạn" autoComplete="nickname" {...register("username")} aria-invalid={!!errors.username} />{errors.username && <p className="field-error" role="alert">{errors.username.message}</p>}</div>}
      <div><label htmlFor="auth-email">Địa chỉ email</label><input id="auth-email" type="email" placeholder="you@example.com" autoComplete="email" {...register("email")} aria-invalid={!!errors.email} />{errors.email && <p className="field-error" role="alert">{errors.email.message}</p>}</div>
      <div><label htmlFor="auth-password">Mật khẩu</label><div className="auth-password"><input id="auth-password" type={showPassword ? "text" : "password"} placeholder={registerMode ? "Tối thiểu 8 ký tự" : "Nhập mật khẩu"} autoComplete={registerMode ? "new-password" : "current-password"} {...register("password")} aria-invalid={!!errors.password} /><button type="button" onClick={() => setShowPassword(value => !value)}>{showPassword ? "Ẩn" : "Hiện"}</button></div>{errors.password && <p className="field-error" role="alert">{errors.password.message}</p>}</div>
      {registerMode && <><div><label htmlFor="auth-confirm">Xác nhận mật khẩu</label><div className="auth-password"><input id="auth-confirm" type={showConfirm ? "text" : "password"} placeholder="Nhập lại mật khẩu" autoComplete="new-password" {...register("confirmPassword")} aria-invalid={!!errors.confirmPassword} /><button type="button" onClick={() => setShowConfirm(value => !value)}>{showConfirm ? "Ẩn" : "Hiện"}</button></div>{errors.confirmPassword && <p className="field-error" role="alert">{errors.confirmPassword.message}</p>}</div><span className="sr-only" aria-live="polite">Độ mạnh mật khẩu: {strength} trên 4</span><p className="auth-hint">Dùng ít nhất 8 ký tự, bao gồm chữ cái, chữ số và ký tự đặc biệt.</p><label className="auth-check"><input type="checkbox" {...register("accepted")} />Tôi đồng ý với Điều khoản sử dụng và Chính sách bảo mật.</label>{errors.accepted && <p className="field-error" role="alert">{errors.accepted.message}</p>}</>}
      {!registerMode && <div className="auth-form-row"><label className="auth-check"><input type="checkbox" {...register("remember")} />Ghi nhớ tôi</label><Link href="/forgot-password">Quên mật khẩu?</Link></div>}
      {emailError && <p className="auth-error" role="alert">{emailError}</p>}
      <button className="auth-submit" type="submit" disabled={!!busy}>{busy === "email" ? "Đang xử lý…" : registerMode ? "Tạo tài khoản →" : "Đăng nhập →"}</button>
      {!registerMode && <details><summary>Chuyển tài khoản email cũ</summary><p>Đăng nhập bằng mật khẩu cũ, sau đó liên kết Firebase trong Hồ sơ.</p><button type="button" className="button secondary" disabled={!!busy} onClick={async () => { setBusy("legacy"); setEmailError(""); try { await signInLegacy({ email: getValues("email"), password: getValues("password"), remember: getValues("remember") }); router.push("/profile/security"); } catch (error) { setEmailError(error.message); } finally { setBusy(""); } }}>Đăng nhập tài khoản cũ</button></details>}
    </form>
    <div className="auth-divider"><span>hoặc tiếp tục với</span></div>
    {walletError && <p className="auth-error" role="alert">{walletError}</p>}
    <div className="auth-provider-grid" aria-label="Phương thức đăng nhập">
      <button className="auth-wallet-button" type="button" onClick={useWallet} disabled={!!busy}><MetaMaskMark /><span>{busy === "wallet" ? "Đang kết nối…" : "Ví MetaMask"}</span></button>
      <button className="auth-wallet-button" type="button" onClick={() => useSocial("discord")} disabled={!!busy}><FaDiscord className="auth-discord-icon" aria-hidden="true" /><span>{busy === "discord" ? "Đang kết nối…" : "Discord"}</span></button>
      <button className="auth-wallet-button" type="button" onClick={() => useSocial("facebook")} disabled={!!busy}><FaFacebook className="auth-facebook-icon" aria-hidden="true" /><span>{busy === "facebook" ? "Đang kết nối…" : "Facebook"}</span></button>
      <button className="auth-wallet-button" type="button" onClick={() => useSocial("google")} disabled={!!busy}><FcGoogle aria-hidden="true" /><span>{busy === "google" ? "Đang kết nối…" : "Google"}</span></button>
    </div>
    {pendingWallet && <form className="auth-fields auth-wallet-email" onSubmit={event => { event.preventDefault(); useWallet(); }}>
      <div><label htmlFor="wallet-email">Email xác thực tài khoản ví</label><input id="wallet-email" type="email" autoComplete="email" placeholder="you@example.com" value={walletEmail} onChange={event => setWalletEmail(event.target.value)} required /></div>
      <p className="auth-hint">Chưa có tài khoản? KRYPT sẽ tạo tài khoản. Email đã đăng ký sẽ được liên kết sau khi bạn xác thực.</p>
      <button className="auth-submit" disabled={!!busy}>Gửi liên kết xác thực</button>
    </form>}
    <p className="auth-switch">{registerMode ? "Đã có tài khoản?" : "Chưa có tài khoản?"} <Link href={registerMode ? "/login" : "/register"}>{registerMode ? "Đăng nhập" : "Đăng ký ngay"}</Link></p>
  </AuthShell>;
}
