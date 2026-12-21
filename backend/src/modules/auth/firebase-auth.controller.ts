import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { firebaseAuth } from "../../config/firebase";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { issueSession, publicUser, tokenHash } from "./auth.service";
import { prepareEmailVerification } from "./email-verification.service";

const emailSchema = z.string().trim().email().max(254).transform(value => value.toLowerCase());
const payload = z.object({ idToken: z.string().min(100).max(10_000), intent: z.enum(["login", "register"]).optional(), username: z.string().trim().min(3).max(40).optional() });

async function identity(idToken: string) {
  const auth = firebaseAuth();
  const decoded = await auth.verifyIdToken(idToken, true);
  const record = await auth.getUser(decoded.uid);
  const provider = decoded.firebase.sign_in_provider;
  if (record.disabled || !["password", "google.com", "facebook.com"].includes(provider) && !(provider === "custom" && decoded.oauthProvider === "discord")) throw new Error("UNSUPPORTED_IDENTITY");
  const parsedEmail = emailSchema.safeParse(record.email);
  if (!parsedEmail.success) throw new Error("MISSING_EMAIL");
  const email = parsedEmail.data;
  if (decoded.email?.toLowerCase() !== email) throw new Error("UNSUPPORTED_IDENTITY");
  const identityUid = provider === "custom" ? `discord:${z.string().regex(/^\d+$/).parse(decoded.discordId)}` : record.uid;
  return { uid: record.uid, identityUid, email, verified: record.emailVerified && decoded.email_verified === true, password: provider === "password", provider, name: record.displayName, authTime: decoded.auth_time };
}

function fail(res: Response, error: any) {
  const status = error.message === "MISSING_EMAIL" ? 422 : error.message === "ACCOUNT_DISABLED" ? 403 : error.code === "P2002" ? 409 : error.code?.startsWith("auth/") || error.message === "UNSUPPORTED_IDENTITY" ? 401 : 503;
  res.status(status).json({ error: status === 422 ? "Hãy cho phép nhà cung cấp chia sẻ email để tạo hoặc liên kết tài khoản." : status === 403 ? "Tài khoản đã bị khóa." : status === 409 ? "Danh tính đã liên kết với tài khoản khác." : status === 401 ? "Phiên xác thực không hợp lệ hoặc đã hết hạn." : "Không thể xác thực lúc này. Hãy thử lại." });
}

export class FirebaseAuthController {
  static async exchange(req: Request, res: Response): Promise<void> {
    const parsed = payload.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Firebase ID token không hợp lệ." }); return; }
    try {
      const id = await identity(parsed.data.idToken);
      const alias = await prisma.firebaseIdentity.findUnique({ where: { uid: id.identityUid }, include: { user: true } });
      let user = alias?.user || await prisma.user.findUnique({ where: { firebaseUid: id.uid } });
      if (user && user.accountStatus !== "ACTIVE") throw new Error("ACCOUNT_DISABLED");
      if (user?.email && user.email !== id.email) { res.status(409).json({ error: "Email danh tính không khớp tài khoản đã liên kết." }); return; }
      if (!user) {
        const emailOwner = await prisma.user.findUnique({ where: { email: id.email } });
        // A provider's verified flag alone never authorizes linking an existing account.
        if (emailOwner || !id.password || !id.verified) {
          res.status(202).json(await prepareEmailVerification(id.email, { firebaseUid: id.uid, identityUid: id.identityUid }, parsed.data.username || id.name)); return;
        }
        user = await prisma.user.create({ data: { firebaseUid: id.uid, email: id.email, emailVerifiedAt: new Date(), firebaseEmailEnabled: true, username: parsed.data.username || id.name || "Thành viên KRYPT" } });
      }
      if (!user.emailVerifiedAt || !id.verified) {
        res.status(202).json(await prepareEmailVerification(id.email, { firebaseUid: id.uid, identityUid: id.identityUid }, parsed.data.username || id.name)); return;
      }
      if (id.provider === "facebook.com" && !user.facebookLinkedAt) user = await prisma.user.update({ where: { id: user.id }, data: { facebookLinkedAt: new Date() } });
      if (id.identityUid !== id.uid && !alias) await prisma.firebaseIdentity.create({ data: { uid: id.identityUid, userId: user.id } });
      res.json(await issueSession(user));
    } catch (error) { fail(res, error); }
  }

  static async prepareEmail(req: Request, res: Response): Promise<void> {
    const parsed = z.object({ email: emailSchema }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Email không hợp lệ." }); return; }
    try { res.status(202).json(await prepareEmailVerification(parsed.data.email)); }
    catch (error) { fail(res, error); }
  }

  static async completeEmail(req: Request, res: Response): Promise<void> {
    const parsed = payload.pick({ idToken: true }).extend({ ticket: z.string().regex(/^[\w-]{43}$/) }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Liên kết xác thực không hợp lệ." }); return; }
    try {
      const id = await identity(parsed.data.idToken);
      const stored = await prisma.authToken.findUnique({ where: { tokenHash: tokenHash(parsed.data.ticket) } });
      if (!stored || stored.usedAt || stored.expiresAt <= new Date()) { res.status(400).json({ error: "Liên kết đã hết hạn hoặc được sử dụng. Hãy đăng nhập để gửi lại." }); return; }
      const pending = JSON.parse(stored.purpose);
      // Email-link sign-in proves mailbox ownership; social tokens cannot complete this step.
      if (pending.type !== "VERIFY_IDENTITY" || pending.email !== id.email || !id.verified || !id.password || id.authTime * 1000 < stored.createdAt.getTime() - 5000) {
        res.status(403).json({ error: "Hãy mở liên kết xác thực được gửi đến đúng email." }); return;
      }
      await prisma.$transaction(async tx => {
        const user = await tx.user.findUnique({ where: { id: stored.userId } });
        if (!user || user.accountStatus !== "ACTIVE") throw new Error("ACCOUNT_DISABLED");
        if (user.email !== id.email) throw new Error("UNSUPPORTED_IDENTITY");
        const uids = [...new Set<string>([id.uid, ...(pending.firebaseUid ? [pending.firebaseUid] : []), ...(pending.identityUid ? [pending.identityUid] : [])])];
        for (const uid of uids) {
          const owner = await tx.user.findUnique({ where: { firebaseUid: uid } });
          const alias = await tx.firebaseIdentity.findUnique({ where: { uid } });
          if (owner && owner.id !== user.id || alias && alias.userId !== user.id) throw Object.assign(new Error("IDENTITY_COLLISION"), { code: "P2002" });
          await tx.firebaseIdentity.upsert({ where: { uid }, update: {}, create: { uid, userId: user.id } });
        }
        if (pending.walletAddress) {
          const owner = await tx.user.findUnique({ where: { walletAddress: pending.walletAddress } });
          if (owner && owner.id !== user.id || user.walletAddress && user.walletAddress !== pending.walletAddress) throw Object.assign(new Error("WALLET_COLLISION"), { code: "P2002" });
        }
        const claimed = await tx.authToken.updateMany({ where: { id: stored.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
        if (claimed.count !== 1) throw new Error("UNSUPPORTED_IDENTITY");
        await tx.user.update({ where: { id: user.id }, data: {
          firebaseUid: user.firebaseUid || id.uid, emailVerifiedAt: user.emailVerifiedAt || new Date(),
          ...(pending.walletAddress ? { walletAddress: pending.walletAddress, walletLinkedAt: new Date() } : {}),
        } });
      });
      // Verification returns to /login without issuing an application session.
      res.json({ success: true });
    } catch (error) { fail(res, error); }
  }

  static async link(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = payload.pick({ idToken: true }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Firebase ID token không hợp lệ." }); return; }
    try {
      const id = await identity(parsed.data.idToken);
      const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!user || user.accountStatus !== "ACTIVE") throw new Error("ACCOUNT_DISABLED");
      const [owner, emailOwner, alias] = await Promise.all([
        prisma.user.findUnique({ where: { firebaseUid: id.uid } }),
        prisma.user.findUnique({ where: { email: id.email } }),
        prisma.firebaseIdentity.findUnique({ where: { uid: id.uid } }),
      ]);
      if (owner && owner.id !== user.id || emailOwner && emailOwner.id !== user.id || alias && alias.userId !== user.id || user.email && user.email !== id.email) { res.status(409).json({ error: "Danh tính hoặc email đã thuộc tài khoản khác." }); return; }
      if (!id.verified) { res.status(403).json({ error: "Hãy xác thực email trước khi liên kết." }); return; }
      const linked = await prisma.$transaction(async tx => {
        await tx.firebaseIdentity.upsert({ where: { uid: id.uid }, update: {}, create: { uid: id.uid, userId: user.id } });
        return tx.user.update({ where: { id: user.id }, data: { firebaseUid: user.firebaseUid || id.uid, email: user.email || id.email, emailVerifiedAt: user.emailVerifiedAt || new Date(), ...(id.password ? { firebaseEmailEnabled: true } : {}), ...(id.provider === "facebook.com" ? { facebookLinkedAt: new Date() } : {}) } });
      });
      res.json({ success: true, user: publicUser(linked) });
    } catch (error) { fail(res, error); }
  }
}
