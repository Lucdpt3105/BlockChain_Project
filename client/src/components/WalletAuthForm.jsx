"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMarketplace } from "../hooks";

const registerSchema = z.object({
  username: z.string().trim().min(3, "Tên cần ít nhất 3 ký tự.").max(40, "Tên không quá 40 ký tự.")
    .regex(/^[\p{L}\p{N}_ .-]+$/u, "Tên chỉ gồm chữ, số, dấu cách, _, . hoặc -."),
  accepted: z.literal(true, { error: "Bạn cần xác nhận để tiếp tục." }),
});
const loginSchema = z.object({ accepted: z.literal(true, { error: "Bạn cần xác nhận để tiếp tục." }) });

export default function WalletAuthForm({ mode }) {
  const router = useRouter();
  const { signInWithWallet } = useMarketplace();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const register = mode === "register";
  const { register: field, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(register ? registerSchema : loginSchema), defaultValues: { username: "", accepted: false },
  });

  async function submit(values) {
    setBusy(true);
    setError("");
    try {
      await signInWithWallet(mode, register ? values.username : undefined);
      router.push("/dashboard");
    } catch (cause) {
      setError(cause.message || "Không thể xác thực ví. Hãy thử lại.");
    } finally { setBusy(false); }
  }

  return (
    <div className="welcome-surface" style={{ minHeight: "100vh" }}>
      <header className="site-header content-width"><Link href="/" className="brand">ArtMarket<span className="brand-dot">.</span></Link><Link href="/" className="button secondary">Về trang chủ</Link></header>
      <main className="content-width" style={{ maxWidth: 540, padding: "44px 0 100px" }}>
        <p className="section-index">TÀI KHOẢN ARTMARKET</p>
        <h1>{register ? "Tạo tài khoản" : "Đăng nhập"}</h1>
        <p className="page-intro" style={{ margin: "20px 0 32px", color: "#b3b3c7" }}>Dùng MetaMask để xác nhận quyền sở hữu ví. Chữ ký đăng nhập không mất phí giao dịch.</p>
        <div className="create-panel" style={{ margin: 0 }}>
          <form onSubmit={handleSubmit(submit)}>
            {register && <><label htmlFor="auth-username">Tên hiển thị</label><input id="auth-username" autoComplete="nickname" {...field("username")} aria-invalid={!!errors.username} /><p role="alert">{errors.username?.message}</p></>}
            <label style={{ display: "flex", alignItems: "start", gap: 12 }}><input type="checkbox" {...field("accepted")} style={{ width: 18, minHeight: 18, marginTop: 2 }} /><span>Tôi đồng ý ký thông điệp bằng ví MetaMask để {register ? "tạo tài khoản" : "đăng nhập"}.</span></label>
            {errors.accepted && <p role="alert">{errors.accepted.message}</p>}
            {error && <div className="message error" role="alert">{error}</div>}
            <button className="button primary" type="submit" disabled={busy} style={{ width: "100%", marginTop: 20 }}>{busy ? "Đang xác thực..." : register ? "Đăng ký bằng ví" : "Đăng nhập bằng ví"}</button>
          </form>
        </div>
        <p style={{ marginTop: 24, color: "#b3b3c7" }}>{register ? "Đã có tài khoản?" : "Chưa có tài khoản?"} <Link href={register ? "/login" : "/register"} style={{ color: "#a5b6ff" }}>{register ? "Đăng nhập" : "Đăng ký"}</Link></p>
      </main>
    </div>
  );
}
