"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { forgotPassword, resetPassword, resendVerification, refreshVerifiedUser, firebaseError } from "../utils/firebaseAuth";
import { useAuth } from "../context/AuthContext";
import AuthShell from "./AuthShell";

const emailSchema = z.object({ email: z.string().trim().email("Email không hợp lệ.") });
const resetSchema = z.object({ password: z.string().min(8).regex(/[a-z]/i).regex(/\d/).regex(/[^\p{L}\p{N}]/u), confirm: z.string() })
  .refine(data => data.password === data.confirm, { path: ["confirm"], message: "Mật khẩu xác nhận chưa khớp." });

export default function RecoveryForm({ mode }) {
  const { signInFirebase } = useAuth();
  const [code, setCode] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, setValue, formState: { errors } } = useForm({ resolver: zodResolver(mode === "reset" ? resetSchema : emailSchema) });
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setCode(query.get("oobCode") || "");
    if (query.get("email")) setValue("email", query.get("email"));
  }, [setValue]);

  async function execute(task) {
    setBusy(true); setFeedback(""); setError("");
    try {
      const result = await task();
      setFeedback(result?.message || "Đã hoàn tất. Hãy kiểm tra email hoặc tiếp tục đăng nhập.");
    }
    catch (cause) { setError(firebaseError(cause)); }
    finally { setBusy(false); }
  }

  return <AuthShell variant="login">
    <div className="auth-form-heading"><h1>{mode === "verify" ? "Xác thực email." : mode === "forgot" ? "Quên mật khẩu?" : "Đặt lại mật khẩu."}</h1><p>{mode === "verify" ? "Kiểm tra hộp thư và mở liên kết Firebase." : mode === "forgot" ? "Nhập email để nhận liên kết đặt lại mật khẩu." : "Tạo mật khẩu mới cho tài khoản của bạn."}</p></div>
    {mode === "verify" && <button className="button secondary full" type="button" disabled={busy} onClick={() => execute(async () => { const user = await refreshVerifiedUser(); if (!user.emailVerified) throw new Error("Email chưa được xác thực. Hãy mở liên kết trong hộp thư trước."); await signInFirebase(user, "register", user.displayName || "Thành viên KRYPT", true); })}>Tôi đã xác thực email</button>}
    {mode === "reset" && !code && <p className="auth-error">Liên kết đặt lại mật khẩu không hợp lệ.</p>}
    {(mode !== "reset" || code) && <form className="auth-fields" onSubmit={handleSubmit(values => execute(() => mode === "forgot" ? forgotPassword(values.email) : mode === "verify" ? resendVerification() : resetPassword(code, values.password)))} noValidate>
      {mode === "reset" ? <><div><label htmlFor="reset-password">Mật khẩu mới</label><input id="reset-password" type="password" autoComplete="new-password" {...register("password")} />{errors.password && <p className="field-error">Dùng ít nhất 8 ký tự, gồm chữ, số và ký tự đặc biệt.</p>}</div><div><label htmlFor="reset-confirm">Xác nhận mật khẩu</label><input id="reset-confirm" type="password" autoComplete="new-password" {...register("confirm")} />{errors.confirm && <p className="field-error">{errors.confirm.message}</p>}</div></> : mode === "forgot" ? <div><label htmlFor="recovery-email">Địa chỉ email</label><input id="recovery-email" type="email" autoComplete="email" placeholder="you@example.com" {...register("email")} />{errors.email && <p className="field-error">{errors.email.message}</p>}</div> : null}
      {error && <p className="auth-error" role="alert">{error}</p>}{feedback && <p className="auth-success" role="status">{feedback}</p>}
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Đang xử lý…" : mode === "verify" ? "Gửi lại email xác thực" : mode === "forgot" ? "Gửi liên kết" : "Đặt lại mật khẩu"}</button>
    </form>}
    <p className="auth-switch"><Link href="/login">← Quay lại đăng nhập</Link></p>
  </AuthShell>;
}
