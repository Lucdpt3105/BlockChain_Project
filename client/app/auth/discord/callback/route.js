import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET(request) {
  const url = new URL(request.url);
  const jar = await cookies();
  const expected = jar.get("artmarket_discord_state")?.value;
  jar.set("artmarket_discord_state", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/auth/discord", maxAge: 0 });
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const valid = expected && state && Buffer.byteLength(expected) === Buffer.byteLength(state) && timingSafeEqual(Buffer.from(expected), Buffer.from(state));
  if (!valid || !code || url.searchParams.has("error")) return NextResponse.redirect(new URL("/login?authError=discord_cancelled", url.origin));
  try {
    const response = await fetch(`${process.env.BACKEND_API_URL || "http://127.0.0.1:4002"}/api/auth/discord/exchange`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(25_000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }),
    });
    const data = await response.json();
    if (!response.ok || !data.customToken) throw new Error();
    const redirect = NextResponse.redirect(new URL("/login?discord=complete", url.origin));
    redirect.cookies.set("artmarket_discord_token", data.customToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 120 });
    return redirect;
  } catch { return NextResponse.redirect(new URL("/login?authError=discord_failed", url.origin)); }
}
