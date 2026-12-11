"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "../context/AuthContext";
import { useMarketplace } from "../hooks";
import { registerEmail } from "../../app/actions/auth";
import AuthShell from "./AuthShell";
import MetaMaskMark from "./MetaMaskMark";

const email = z.string().trim().email("Email không hợp lệ.").max(254);
const password = z.string().min(8, "Mật khẩu cần ít nhất 8 ký tự.").max(128)
  .regex(/[a-z]/i, "Mật khẩu cần có chữ cái.").regex(/\d/, "Mật khẩu cần có chữ số.");
const loginSchema = z.object({ email, password: z.string().min(1, "Hãy nhập mật khẩu."), remember: z.boolean() });
const registerSchema = z.object({
  username: z.string().trim().min(3, "Tên cần ít nhất 3 ký tự.").max(40, "Tên không quá 40 ký tự.")
    .regex(/^[\p{L}\p{N}_ .-]+$/u, "Tên chỉ gồm chữ, số, dấu cách, _, . hoặc -."),
  email, password, confirmPassword: z.string(), accepted: z.literal(true, { error: "Bạn cần đồng ý điều khoản để tiếp tục." }),
}).refine(values => values.password === values.confirmPassword, { path: ["confirmPassword"], message: "Mật khẩu xác nhận chưa khớp." });

function safeDestination() {
  const value = new URLSearchParams(window.location.search).get("next");
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/profile";
  try { const url = new URL(value, window.location.origin); return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : "/profile"; }
  catch { return "/profile"; }
}

export default function WalletAuthForm({ mode }) {
  const router = useRouter();
  const { signInEmail } = useAuth();
  const { signInWithWallet } = useMarketplace();
  const registerMode = mode === "register";
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const { register, handleSubmit, watch, getValues, formState: { errors } } = useForm({
    resolver: zodResolver(registerMode ? registerSchema : loginSchema),
    defaultValues: { username: "", email: "", password: "", confirmPassword: "", accepted: false, remember: false },
  });
  const pass = watch("password") || "";
  const strength = [pass.length >= 8, /[a-z]/i.test(pass), /\d/.test(pass), /[^\w]/.test(pass)].filter(Boolean).length;
  useEffect(() => { setError(""); setMessage(""); }, [mode]);

  async function submit(values) {
    setBusy(true); setError(""); setMessage("");
    try {
      if (registerMode) {
        const result = await registerEmail({ username: values.username, email: values.email, password: values.password });
        if (!result.success) throw new Error(result.error);
        router.push(`/verify-email?email=${encodeURIComponent(values.email)}`);
      } else {
        await signInEmail({ email: values.email, password: values.password, remember: values.remember });
        router.push(safeDestination());
      }
    } catch (cause) { setError(cause.message || "Không thể xác thực. Hãy thử lại."); }
    finally { setBusy(false); }
  }

  async function useWallet() {
    setBusy(true); setError(""); setMessage("");
    try {
      await signInWithWallet(mode, registerMode ? (getValues("username").trim() || "Nghệ sĩ KRYPT") : undefined);
      router.push(safeDestination());
    } catch (cause) { setError(cause.message || "Không thể xác thực MetaMask."); }
    finally { setBusy(false); }
  }

  return <AuthShell variant={mode}>
    <div className="auth-form-heading"><h1>{registerMode ? "Tạo tài khoản." : "Chào mừng trở lại."}</h1><p>{registerMode ? "Bắt đầu hành trình của bạn cùng KRYPT." : "Đăng nhập để tiếp tục hành trình sáng tạo."}</p></div>
    <form onSubmit={handleSubmit(submit)} noValidate className="auth-fields">
      {registerMode && <div><label htmlFor="auth-username">Tên hiển thị</label><input id="auth-username" placeholder="Tên của bạn" autoComplete="nickname" {...register("username")} aria-invalid={!!errors.username} />{errors.username && <p className="field-error" role="alert">{errors.username.message}</p>}</div>}
      <div><label htmlFor="auth-email">Địa chỉ email</label><input id="auth-email" type="email" placeholder="you@example.com" autoComplete="email" {...register("email")} aria-invalid={!!errors.email} />{errors.email && <p className="field-error" role="alert">{errors.email.message}</p>}</div>
      <div><label htmlFor="auth-password">Mật khẩu</label><div className="auth-password"><input id="auth-password" type={showPassword ? "text" : "password"} placeholder={registerMode ? "Tối thiểu 8 ký tự" : "Nhập mật khẩu"} autoComplete={registerMode ? "new-password" : "current-password"} {...register("password")} aria-invalid={!!errors.password} /><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>{showPassword ? "Ẩn" : "Hiện"}</button></div>{errors.password && <p className="field-error" role="alert">{errors.password.message}</p>}</div>
      {registerMode && <><div><label htmlFor="auth-confirm">Xác nhận mật khẩu</label><div className="auth-password"><input id="auth-confirm" type={showConfirm ? "text" : "password"} placeholder="Nhập lại mật khẩu" autoComplete="new-password" {...register("confirmPassword")} aria-invalid={!!errors.confirmPassword} /><button type="button" onClick={() => setShowConfirm(value => !value)} aria-label={showConfirm ? "Ẩn xác nhận mật khẩu" : "Hiện xác nhận mật khẩu"}>{showConfirm ? "Ẩn" : "Hiện"}</button></div>{errors.confirmPassword && <p className="field-error" role="alert">{errors.confirmPassword.message}</p>}</div><div className="auth-strength" aria-label={`Độ mạnh mật khẩu: ${strength} trên 4`}>{[0, 1, 2, 3].map(index => <span key={index} className={index < strength ? "is-active" : ""} />)}</div><p className="auth-hint">Dùng ít nhất 8 ký tự, gồm chữ và số.</p><label className="auth-check"><input type="checkbox" {...register("accepted")} />Tôi đồng ý với Điều khoản sử dụng và Chính sách bảo mật.</label>{errors.accepted && <p className="field-error" role="alert">{errors.accepted.message}</p>}</>}
      {!registerMode && <div className="auth-form-row"><label className="auth-check"><input type="checkbox" {...register("remember")} />Ghi nhớ tôi</label><Link href="/forgot-password">Quên mật khẩu?</Link></div>}
      {error && <><p className="auth-error" role="alert">{error}</p>{registerMode && <Link href={`/verify-email?email=${encodeURIComponent(getValues("email") || "")}`} className="auth-recovery-link">Gửi lại email xác thực</Link>}</>}{message && <p className="auth-success" role="status">{message}</p>}
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Đang xử lý…" : registerMode ? "Tạo tài khoản →" : "Đăng nhập →"}</button>
    </form>
    <div className="auth-divider"><span>hoặc tiếp tục với</span></div>
    <button className="auth-wallet-button" type="button" onClick={useWallet} disabled={busy}><MetaMaskMark />{registerMode ? "Tiếp tục với MetaMask" : "MetaMask"}</button>
    <p className="auth-switch">{registerMode ? "Đã có tài khoản?" : "Chưa có tài khoản?"} <Link href={registerMode ? "/login" : "/register"}>{registerMode ? "Đăng nhập" : "Đăng ký ngay"}</Link></p>
  </AuthShell>;
}
