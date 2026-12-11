import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { firebaseAuth } from "../../config/firebase";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { issueSession, publicUser } from "./auth.service";

const payload = z.object({ idToken: z.string().min(100).max(10_000), intent: z.enum(["login", "register"]).optional(), username: z.string().trim().min(3).max(40).optional() });

async function identity(idToken: string) {
  const auth = firebaseAuth();
  const decoded = await auth.verifyIdToken(idToken, true);
  const firebaseUser = await auth.getUser(decoded.uid);
  const password = decoded.firebase.sign_in_provider === "password";
  const facebook = decoded.firebase.sign_in_provider === "facebook.com" || firebaseUser.providerData.some(p => p.providerId === "facebook.com");
  if (!password && !facebook) throw new Error("Phương thức Firebase chưa được hỗ trợ.");
  const email = firebaseUser.email?.toLowerCase() || null;
  const verified = Boolean(firebaseUser.emailVerified);
  return { uid: decoded.uid, email, verified, password, facebook, name: firebaseUser.displayName };
}

export class FirebaseAuthController {
  static async exchange(req: Request, res: Response): Promise<void> {
    const parsed = payload.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Firebase ID token không hợp lệ." }); return; }
    try {
      const id = await identity(parsed.data.idToken);
      let user = await prisma.user.findUnique({ where: { firebaseUid: id.uid } });
      if (!user) {
        if (parsed.data.intent !== "register") { res.status(404).json({ error: "Tài khoản chưa đăng ký. Hãy xác nhận tạo tài khoản.", requiresRegistration: true }); return; }
        if (id.email && await prisma.user.findUnique({ where: { email: id.email } })) { res.status(409).json({ error: "Email đã thuộc tài khoản KRYPT khác. Hãy đăng nhập tài khoản đó và liên kết trong hồ sơ.", code: "EMAIL_COLLISION" }); return; }
        if (id.password && !id.verified) { res.status(403).json({ error: "Hãy xác thực email qua Firebase trước khi tạo tài khoản KRYPT." }); return; }
        user = await prisma.user.create({ data: { firebaseUid: id.uid, email: id.email, emailVerifiedAt: id.verified ? new Date() : null, firebaseEmailEnabled: id.password, facebookLinkedAt: id.facebook ? new Date() : null, username: parsed.data.username || id.name || "Thành viên KRYPT" } });
      } else {
        if (user.accountStatus !== "ACTIVE") { res.status(403).json({ error: "Tài khoản đã bị khóa." }); return; }
        if (id.password && !id.verified) { res.status(403).json({ error: "Hãy xác thực email trước khi đăng nhập." }); return; }
        if (id.email && user.email && id.email !== user.email) { res.status(409).json({ error: "Email Firebase không khớp hồ sơ KRYPT. Hãy liên hệ quản trị viên." }); return; }
        user = await prisma.user.update({ where: { id: user.id }, data: { email: user.email || id.email, emailVerifiedAt: id.verified ? user.emailVerifiedAt || new Date() : user.emailVerifiedAt, firebaseEmailEnabled: id.password || user.firebaseEmailEnabled, facebookLinkedAt: id.facebook ? user.facebookLinkedAt || new Date() : user.facebookLinkedAt } });
      }
      res.json(await issueSession(user));
    } catch (error: any) {
      res.status(error.code === "P2002" ? 409 : error.code?.startsWith("auth/") ? 401 : 503).json({ error: error.code === "P2002" ? "Danh tính đã thuộc tài khoản khác." : error.code?.startsWith("auth/") ? "Phiên Firebase không hợp lệ hoặc đã hết hạn." : "Không thể xác thực Firebase lúc này." });
    }
  }

  static async link(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = payload.pick({ idToken: true }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Firebase ID token không hợp lệ." }); return; }
    try {
      const id = await identity(parsed.data.idToken);
      const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!user || user.accountStatus !== "ACTIVE") { res.status(403).json({ error: "Tài khoản không khả dụng." }); return; }
      if (user.firebaseUid && user.firebaseUid !== id.uid) { res.status(409).json({ error: "Tài khoản đã liên kết Firebase khác. Hãy đăng nhập đúng danh tính để thêm phương thức." }); return; }
      const owner = await prisma.user.findUnique({ where: { firebaseUid: id.uid } });
      if (owner && owner.id !== user.id) { res.status(409).json({ error: "Danh tính Firebase đã thuộc tài khoản khác." }); return; }
      if (id.email) {
        const emailOwner = await prisma.user.findUnique({ where: { email: id.email } });
        if (emailOwner && emailOwner.id !== user.id) { res.status(409).json({ error: "Email đã thuộc tài khoản khác." }); return; }
      }
      if (user.email && id.email && user.email !== id.email) { res.status(409).json({ error: "Email Firebase khác email của hồ sơ hiện tại." }); return; }
      if (id.password && !id.verified) { res.status(403).json({ error: "Hãy xác thực email trước khi liên kết." }); return; }
      const linked = await prisma.user.update({ where: { id: user.id }, data: { firebaseUid: id.uid, email: user.email || id.email, emailVerifiedAt: id.verified ? new Date() : user.emailVerifiedAt, firebaseEmailEnabled: id.password || user.firebaseEmailEnabled, facebookLinkedAt: id.facebook ? new Date() : user.facebookLinkedAt, passwordHash: null } });
      res.json({ success: true, user: publicUser(linked) });
    } catch (error: any) { res.status(error.code === "P2002" ? 409 : 503).json({ error: error.code === "P2002" ? "Danh tính đã thuộc tài khoản khác." : "Không thể liên kết Firebase lúc này." }); }
  }
}
