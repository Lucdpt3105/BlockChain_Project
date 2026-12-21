import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

export async function GET(request) {
  const origin = new URL(request.url).origin;
  const state = randomBytes(32).toString("base64url");
  try {
    const response = await fetch(`${process.env.BACKEND_API_URL || "http://127.0.0.1:4002"}/api/auth/discord/authorize`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state }),
    });
    const data = await response.json();
    if (!response.ok || !data.url) throw new Error();
    const redirect = NextResponse.redirect(data.url);
    redirect.cookies.set("artmarket_discord_state", state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/auth/discord", maxAge: 600 });
    return redirect;
  } catch { return NextResponse.redirect(new URL("/login?authError=discord_unavailable", origin)); }
}
