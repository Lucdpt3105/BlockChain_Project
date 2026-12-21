"use server";

import { z } from "zod";
import { cookies } from "next/headers";

const WalletSignatureSchema = z.object({
  message: z.string().min(1).max(4_000),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
  intent: z.enum(["login", "register"]).optional(),
  username: z.string().trim().min(3).max(40).optional(),
  email: z.string().trim().email().max(254).optional(),
});
const emailSchema = z.string().trim().email().max(254).transform(value => value.toLowerCase());

const backendOrigin = (process.env.BACKEND_API_URL || "http://127.0.0.1:4002").replace(/\/$/, "");

async function backend(path, body, authorization) {
  try {
    const response = await fetch(`${backendOrigin}/api/auth${path}`, {
      method: "POST", cache: "no-store",
      headers: { "Content-Type": "application/json", ...(authorization ? { Authorization: `Bearer ${authorization}` } : {}) },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    return response.ok ? data : { success: false, ...data, error: data.error || "Không thể xử lý yêu cầu." };
  } catch { return { success: false, error: "Không kết nối được máy chủ. Hãy thử lại." }; }
}

async function saveRefreshCookie(refreshToken, remember = true) {
  const jar = await cookies();
  jar.set("artmarket_refresh", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: 7 * 24 * 60 * 60 } : {}),
  });
  if (remember) jar.set("artmarket_remember", "1", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 24 * 60 * 60 });
  else jar.delete("artmarket_remember");
}

export async function verifyWalletSignature(input) {
  const parsed = WalletSignatureSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Thông điệp hoặc chữ ký ví không hợp lệ." };

  try {
    const response = await fetch(`${backendOrigin}/api/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) return { ...data, success: false, error: data.error || "Không thể xác thực chữ ký ví." };
    await saveRefreshCookie(data.refreshToken);
    return { success: true, token: data.token, user: data.user };
  } catch {
    return { success: false, error: "Không kết nối được backend để xác thực ví." };
  }
}

export async function refreshWalletSession() {
  const jar = await cookies();
  const refreshToken = jar.get("artmarket_refresh")?.value;
  if (!refreshToken) return { success: false };
  try {
    const response = await fetch(`${backendOrigin}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      jar.delete("artmarket_refresh");
      return { success: false, error: data.error };
    }
    await saveRefreshCookie(data.refreshToken, jar.has("artmarket_remember"));
    return { success: true, token: data.token, user: data.user };
  } catch {
    return { success: false, error: "Không làm mới được phiên đăng nhập." };
  }
}

export async function loginLegacyEmail(input) {
  const parsed = z.object({ email: emailSchema, password: z.string().min(1).max(128), remember: z.boolean().optional() }).safeParse(input);
  if (!parsed.success) return { success: false, error: "Email hoặc mật khẩu không hợp lệ." };
  const result = await backend("/legacy/login", { email: parsed.data.email, password: parsed.data.password });
  if (result.success) {
    await saveRefreshCookie(result.refreshToken, parsed.data.remember === true);
    return { success: true, token: result.token, user: result.user };
  }
  return result;
}

export async function exchangeFirebase(input) {
  const parsed = z.object({ idToken: z.string().min(100).max(10_000), intent: z.enum(["login", "register"]), username: z.string().trim().min(3).max(40).optional(), remember: z.boolean().optional() }).safeParse(input);
  if (!parsed.success) return { success: false, error: "Thông tin Firebase không hợp lệ." };
  const result = await backend("/firebase/exchange", parsed.data);
  if (result.success) {
    await saveRefreshCookie(result.refreshToken, parsed.data.remember === true);
    return { success: true, token: result.token, user: result.user };
  }
  return result;
}

export async function prepareEmailVerification(email) {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return { success: false, error: "Email không hợp lệ." };
  return backend("/email/prepare", { email: parsed.data });
}

export async function completeEmailVerification(input) {
  const parsed = z.object({ ticket: z.string().regex(/^[\w-]{43}$/), idToken: z.string().min(100).max(10_000) }).safeParse(input);
  if (!parsed.success) return { success: false, error: "Liên kết xác thực không hợp lệ." };
  const result = await backend("/email/complete", parsed.data);
  if (result.success) {
    await saveRefreshCookie(result.refreshToken, true);
    return { success: true, token: result.token, user: result.user };
  }
  return result;
}

export async function consumeDiscordToken() {
  const jar = await cookies();
  const token = jar.get("artmarket_discord_token")?.value;
  jar.delete("artmarket_discord_token");
  return token || null;
}

async function accessFromCookie() {
  const refreshed = await refreshWalletSession();
  return refreshed.success ? refreshed.token : null;
}

export async function linkFirebaseIdentity(idToken) {
  const parsed = z.string().min(100).max(10_000).safeParse(idToken);
  if (!parsed.success) return { success: false, error: "Firebase ID token không hợp lệ." };
  const token = await accessFromCookie();
  return token ? backend("/firebase/link", { idToken: parsed.data }, token) : { success: false, error: "Hãy đăng nhập lại." };
}

export async function linkWalletSignature(input) {
  const parsed = WalletSignatureSchema.pick({ message: true, signature: true }).safeParse(input);
  if (!parsed.success) return { success: false, error: "Chữ ký ví không hợp lệ." };
  const token = await accessFromCookie();
  if (!token) return { success: false, error: "Hãy đăng nhập lại." };
  return backend("/link/verify", parsed.data, token);
}

export async function createLinkChallenge() {
  const token = await accessFromCookie();
  if (!token) return { success: false, error: "Hãy đăng nhập lại." };
  return backend("/link/nonce", {}, token);
}

export async function logoutAccount() {
  const jar = await cookies();
  const refreshToken = jar.get("artmarket_refresh")?.value;
  jar.delete("artmarket_refresh");
  jar.delete("artmarket_remember");
  if (refreshToken) await backend("/logout", { refreshToken });
  return { success: true };
}
