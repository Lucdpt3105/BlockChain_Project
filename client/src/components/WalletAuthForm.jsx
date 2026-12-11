"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FaFacebookF } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useMarketplace } from "../hooks";
import { firebaseAuth, registerWithEmail, loginWithEmail, loginWithFacebook, firebaseError } from "../utils/firebaseAuth";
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
  const [facebookError, setFacebookError] = useState("");
  const [pendingFacebook, setPendingFacebook] = useState(null);
  const [pendingWallet, setPendingWallet] = useState(false);
  const [busy, setBusy] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const { register, handleSubmit, getValues, watch, formState: { errors } } = useForm({
    resolver: zodResolver(registerMode ? registerSchema : loginSchema),
    defaultValues: { username: "", email: "", password: "", confirmPassword: "", accepted: false, remember: false },
  });
  const enteredPassword = watch("password") || "";
  const strength = [enteredPassword.length >= 8, /[a-z]/i.test(enteredPassword), /\d/.test(enteredPassword), /[^\p{L}\p{N}]/u.test(enteredPassword)].filter(Boolean).length;
  useEffect(() => { setEmailError(""); setWalletError(""); setFacebookError(""); setPendingFacebook(null); setPendingWallet(false); }, [mode]);

  async function submit(values) {
    setBusy("email"); setEmailError("");
    try {
      if (registerMode) {
        await registerWithEmail(values.email, values.password, values.username);
        router.push(`/verify-email?email=${encodeURIComponent(values.email)}`);
      } else {
        const user = await loginWithEmail(values.email, values.password);
        await user.reload();
        if (!firebaseAuth().currentUser.emailVerified) throw new Error("Hãy xác thực email qua liên kết Firebase trước khi đăng nhập.");
        await signInFirebase(firebaseAuth().currentUser, "login", undefined, values.remember);
        router.push(destination());
      }
    } catch (error) { setEmailError(firebaseError(error)); }
    finally { setBusy(""); }
  }

  async function useWallet(intent = mode) {
    setBusy("wallet"); setWalletError(""); setPendingWallet(false);
    try {
      await signInWithWallet(intent, intent === "register" ? (getValues("username").trim() || "Nghệ sĩ KRYPT") : undefined);
      router.push(destination());
    } catch (error) {
      if (intent === "login" && /chưa đăng ký|chưa có tài khoản|chưa tồn tại/i.test(error?.message || "")) setPendingWallet(true);
      setWalletError(error?.message || "Không thể xác thực MetaMask.");
    } finally { setBusy(""); }
  }

  async function useFacebook(confirmed = false) {
    setBusy("facebook"); setFacebookError("");
    try {
      if (registerMode && !getValues("accepted")) throw new Error("Bạn cần đồng ý Điều khoản sử dụng và Chính sách bảo mật trước khi tạo tài khoản.");
      const user = pendingFacebook || await loginWithFacebook();
      try {
        await signInFirebase(user, registerMode || confirmed ? "register" : "login", getValues("username").trim() || undefined, true);
      } catch (error) {
        if (error.requiresRegistration && !registerMode && !confirmed) { setPendingFacebook(user); setFacebookError("Facebook này chưa có tài khoản KRYPT. Xác nhận tạo tài khoản mới để tiếp tục."); return; }
        throw error;
      }
      setPendingFacebook(null);
      router.push(destination());
    } catch (error) { setFacebookError(firebaseError(error)); }
    finally { setBusy(""); }
  }

  return <AuthShell variant={mode}>
    <div className="auth-form-heading"><h1>{registerMode ? "Tạo tài khoản." : "Chào mừng trở lại."}</h1><p>{registerMode ? "Bắt đầu hành trình của bạn cùng KRYPT." : "Đăng nhập để tiếp tục hành trình sáng tạo."}</p></div>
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
    <button className="auth-wallet-button" type="button" onClick={() => useWallet()} disabled={!!busy}><MetaMaskMark />{registerMode ? "Tiếp tục với MetaMask" : "MetaMask"}</button>
    {pendingWallet && <button className="button secondary full" type="button" onClick={() => useWallet("register")} disabled={!!busy}>Xác nhận tạo tài khoản bằng ví</button>}
    {facebookError && <p className="auth-error" role="alert">{facebookError}</p>}
    <button className="auth-wallet-button auth-facebook-button" type="button" onClick={() => useFacebook()} disabled={!!busy}><span className="auth-facebook-mark" aria-hidden="true"><FaFacebookF /></span>Tiếp tục với Facebook</button>
    {pendingFacebook && <button className="button secondary full" type="button" onClick={() => useFacebook(true)} disabled={!!busy}>Xác nhận tạo tài khoản bằng Facebook</button>}
    <p className="auth-switch">{registerMode ? "Đã có tài khoản?" : "Chưa có tài khoản?"} <Link href={registerMode ? "/login" : "/register"}>{registerMode ? "Đăng nhập" : "Đăng ký ngay"}</Link></p>
  </AuthShell>;
}
