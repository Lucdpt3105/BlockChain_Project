"use server";

import { z } from "zod";
import { cookies } from "next/headers";

const WalletSignatureSchema = z.object({
  message: z.string().min(1).max(4_000),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
  intent: z.enum(["login", "register"]).optional(),
  username: z.string().trim().min(3).max(40).optional(),
});

const backendOrigin = (process.env.BACKEND_API_URL || "http://127.0.0.1:4002").replace(/\/$/, "");

async function saveRefreshCookie(refreshToken) {
  const jar = await cookies();
  jar.set("artmarket_refresh", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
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
    if (!response.ok) return { success: false, error: data.error || "Không thể xác thực chữ ký ví." };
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
    await saveRefreshCookie(data.refreshToken);
    return { success: true, token: data.token, user: data.user };
  } catch {
    return { success: false, error: "Không làm mới được phiên đăng nhập." };
  }
}
