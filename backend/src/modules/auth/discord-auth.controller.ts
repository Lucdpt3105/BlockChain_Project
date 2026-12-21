import { Request, Response } from "express";
import { z } from "zod";
import { firebaseAuth } from "../../config/firebase";
import { prisma } from "../../config/prisma";

function config() {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("NOT_CONFIGURED");
  const redirectUri = new URL("/auth/discord/callback", process.env.CLIENT_URL || "http://127.0.0.1:3000").href;
  return { clientId, clientSecret, redirectUri };
}

export class DiscordAuthController {
  static authorize(req: Request, res: Response): void {
    const parsed = z.object({ state: z.string().regex(/^[\w-]{43}$/) }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Phiên OAuth không hợp lệ." }); return; }
    try {
      const { clientId, redirectUri } = config();
      const url = new URL("https://discord.com/oauth2/authorize");
      url.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code", scope: "identify email", state: parsed.data.state }).toString();
      res.json({ success: true, url: url.href });
    } catch { res.status(503).json({ error: "Discord chưa được cấu hình trên máy chủ." }); }
  }

  static async exchange(req: Request, res: Response): Promise<void> {
    const parsed = z.object({ code: z.string().min(1).max(2048) }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Mã Discord không hợp lệ." }); return; }
    try {
      const { clientId, clientSecret, redirectUri } = config();
      const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
        method: "POST", signal: AbortSignal.timeout(10_000),
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "authorization_code", code: parsed.data.code, redirect_uri: redirectUri }),
      });
      const token = await tokenResponse.json() as { access_token?: string };
      if (!tokenResponse.ok || !token.access_token) throw new Error("INVALID_DISCORD");
      const profileResponse = await fetch("https://discord.com/api/users/@me", { signal: AbortSignal.timeout(10_000), headers: { Authorization: `Bearer ${token.access_token}` } });
      const parsedProfile = z.object({ id: z.string().regex(/^\d+$/), email: z.string().email(), verified: z.literal(true), global_name: z.string().nullish(), username: z.string() }).safeParse(await profileResponse.json());
      if (!profileResponse.ok || !parsedProfile.success) { res.status(403).json({ error: "Hãy xác thực email trên Discord và cho phép chia sẻ email trước khi tiếp tục." }); return; }
      const profile = parsedProfile.data;
      const auth = firebaseAuth();
      const discordUid = `discord:${profile.id}`;
      const linked = await prisma.firebaseIdentity.findUnique({ where: { uid: discordUid }, include: { user: true } });
      let record;
      try { record = await auth.getUser(linked?.user.firebaseUid || discordUid); }
      catch (error: any) {
        if (error.code !== "auth/user-not-found") throw error;
        // Keep Discord's stable subject separate; aliases are attached only after a mailbox proof.
        // Firebase enforces one email per user, so reuse its canonical identity when present.
        try { record = await auth.getUserByEmail(profile.email.toLowerCase()); }
        catch (lookupError: any) {
          if (lookupError.code !== "auth/user-not-found") throw lookupError;
          record = await auth.createUser({ uid: discordUid, email: profile.email.toLowerCase(), emailVerified: true, displayName: profile.global_name || profile.username });
        }
      }
      if (record.disabled || linked?.user.accountStatus && linked.user.accountStatus !== "ACTIVE" || !linked && record.email?.toLowerCase() !== profile.email.toLowerCase()) throw new Error("INVALID_DISCORD");
      const customToken = await auth.createCustomToken(record.uid, { oauthProvider: "discord", discordId: profile.id });
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, customToken });
    } catch (error: any) { res.status(error.message === "NOT_CONFIGURED" ? 503 : 401).json({ error: error.message === "NOT_CONFIGURED" ? "Discord chưa được cấu hình trên máy chủ." : "Không thể xác thực Discord. Hãy đăng nhập lại." }); }
  }
}
