"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { requestPasswordReset, resendEmailVerification, resetPassword, verifyEmailToken } from "../../app/actions/auth";
import AuthShell from "./AuthShell";

const emailSchema = z.object({ email: z.string().trim().email("Email không hợp lệ.") });
const resetSchema = z.object({ password: z.string().min(8, "Cần ít nhất 8 ký tự.").regex(/[a-z]/i, "Cần có chữ cái.").regex(/\d/, "Cần có chữ số."), confirm: z.string() })
  .refine(data => data.password === data.confirm, { path: ["confirm"], message: "Mật khẩu xác nhận chưa khớp." });

export default function RecoveryForm({ mode }) {
  const [token, setToken] = useState("");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, setValue, formState: { errors } } = useForm({ resolver: zodResolver(mode === "reset" ? resetSchema : emailSchema) });

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setToken(query.get("token") || "");
    if (query.get("email")) setValue("email", query.get("email"));
  }, [setValue]);

  async function execute(task) {
    setBusy(true); setFeedback(""); setError("");
    try {
      const result = await task();
      if (!result.success) throw new Error(result.error);
      setFeedback(result.message || "Đã hoàn tất.");
    } catch (cause) { setError(cause.message || "Không thể xử lý. Hãy thử lại."); }
    finally { setBusy(false); }
  }

  const title = mode === "verify" ? "Xác thực email." : mode === "forgot" ? "Quên mật khẩu?" : "Đặt lại mật khẩu.";
  return <AuthShell variant="login">
    <div className="auth-form-heading"><h1>{title}</h1><p>{mode === "verify" ? "Kiểm tra hộp thư và mở liên kết xác thực." : mode === "forgot" ? "Nhập email để nhận liên kết đặt lại mật khẩu." : "Tạo mật khẩu mới cho tài khoản của bạn."}</p></div>
    {mode === "verify" && token && <button className="auth-submit" type="button" disabled={busy} onClick={() => execute(() => verifyEmailToken(token))}>Xác thực email</button>}
    {mode === "reset" && !token && <p className="auth-error">Liên kết đặt lại mật khẩu không hợp lệ.</p>}
    {(mode !== "reset" || token) && <form className="auth-fields" onSubmit={handleSubmit(values => execute(() => mode === "forgot" ? requestPasswordReset(values.email) : mode === "verify" ? resendEmailVerification(values.email) : resetPassword({ token, password: values.password })))} noValidate>
      {mode === "reset" ? <><div><label htmlFor="reset-password">Mật khẩu mới</label><input id="reset-password" type="password" autoComplete="new-password" {...register("password")} />{errors.password && <p className="field-error">{errors.password.message}</p>}</div><div><label htmlFor="reset-confirm">Xác nhận mật khẩu</label><input id="reset-confirm" type="password" autoComplete="new-password" {...register("confirm")} />{errors.confirm && <p className="field-error">{errors.confirm.message}</p>}</div></> : <div><label htmlFor="recovery-email">Địa chỉ email</label><input id="recovery-email" type="email" autoComplete="email" placeholder="you@example.com" {...register("email")} />{errors.email && <p className="field-error">{errors.email.message}</p>}</div>}
      {error && <p className="auth-error" role="alert">{error}</p>}{feedback && <p className="auth-success" role="status">{feedback}</p>}
      <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Đang xử lý…" : mode === "verify" ? "Gửi lại email xác thực" : mode === "forgot" ? "Gửi liên kết" : "Đặt lại mật khẩu"}</button>
    </form>}
    <p className="auth-switch"><Link href="/login">← Quay lại đăng nhập</Link></p>
  </AuthShell>;
}
