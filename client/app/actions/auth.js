"use server";

import { z } from "zod";

const WalletSignatureSchema = z.object({
  message: z.string().min(1).max(4_000),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
});

export async function verifyWalletSignature(input) {
  const parsed = WalletSignatureSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: "Thông điệp hoặc chữ ký ví không hợp lệ." };

  const backendOrigin = (process.env.BACKEND_API_URL || "http://127.0.0.1:4002").replace(/\/$/, "");
  try {
    const response = await fetch(`${backendOrigin}/api/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return { success: false, error: data.error || "Không thể xác thực chữ ký ví." };
    return { success: true, token: data.token, user: data.user };
  } catch {
    return { success: false, error: "Không kết nối được backend để xác thực ví." };
  }
}
