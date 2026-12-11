import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { checkPassword, hashPassword, issueOneTimeToken, issueSession } from "./auth.service";
import { mailReady, sendAccountEmail } from "./email.service";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { consumeOneTimeToken, issueOneTimeToken as issueToken } from "./auth.service";

const email = z.string().trim().email().max(254).transform(v => v.toLowerCase());
const password = z.string().min(8).max(128).regex(/[a-z]/i).regex(/\d/);
const signup = z.object({
  email, password,
  username: z.string().trim().min(3).max(40).regex(/^[\p{L}\p{N}_ .-]+$/u),
});
const signin = z.object({ email, password: z.string().min(1).max(128) });

export class EmailAuthController {
  static async verifyEmail(req: Request, res: Response): Promise<void> {
    const token = z.string().min(40).max(100).safeParse(req.body?.token);
    if (!token.success) { res.status(400).json({ error: "Liên kết xác thực không hợp lệ." }); return; }
    try {
      const claim = await consumeOneTimeToken(token.data, "VERIFY_EMAIL");
      if (!claim) { res.status(400).json({ error: "Liên kết đã hết hạn hoặc đã được sử dụng." }); return; }
      await prisma.user.update({ where: { id: claim.userId }, data: { emailVerifiedAt: new Date() } });
      res.json({ success: true, message: "Email đã được xác thực. Bạn có thể đăng nhập." });
    } catch { res.status(500).json({ error: "Không thể xác thực email lúc này." }); }
  }

  static async resendVerification(req: Request, res: Response): Promise<void> {
    const parsed = email.safeParse(req.body?.email);
    if (!parsed.success) { res.status(400).json({ error: "Email không hợp lệ." }); return; }
    try {
      const user = await prisma.user.findUnique({ where: { email: parsed.data } });
      if (user && !user.emailVerifiedAt && mailReady()) {
        const token = await issueToken(user.id, "VERIFY_EMAIL", 30);
        await sendAccountEmail(parsed.data, "verify-email", token);
      }
      res.json({ success: true, message: "Nếu email cần xác thực, chúng tôi đã gửi liên kết mới." });
    } catch { res.status(503).json({ error: "Chưa thể gửi email lúc này." }); }
  }

  static async forgotPassword(req: Request, res: Response): Promise<void> {
    const parsed = email.safeParse(req.body?.email);
    if (!parsed.success) { res.status(400).json({ error: "Email không hợp lệ." }); return; }
    try {
      const user = await prisma.user.findUnique({ where: { email: parsed.data } });
      if (user?.emailVerifiedAt && mailReady()) {
        const token = await issueToken(user.id, "RESET_PASSWORD", 20);
        await sendAccountEmail(parsed.data, "reset-password", token);
      }
      res.json({ success: true, message: "Nếu email đã đăng ký, chúng tôi đã gửi liên kết đặt lại mật khẩu." });
    } catch { res.status(503).json({ error: "Chưa thể gửi email lúc này." }); }
  }

  static async resetPassword(req: Request, res: Response): Promise<void> {
    const parsed = z.object({ token: z.string().min(40).max(100), password }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Liên kết hoặc mật khẩu không hợp lệ." }); return; }
    try {
      const claim = await consumeOneTimeToken(parsed.data.token, "RESET_PASSWORD");
      if (!claim) { res.status(400).json({ error: "Liên kết đã hết hạn hoặc đã được sử dụng." }); return; }
      await prisma.$transaction([
        prisma.user.update({ where: { id: claim.userId }, data: { passwordHash: await hashPassword(parsed.data.password) } }),
        prisma.refreshToken.updateMany({ where: { userId: claim.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
      ]);
      res.json({ success: true, message: "Đã đặt lại mật khẩu. Hãy đăng nhập lại." });
    } catch { res.status(500).json({ error: "Không thể đặt lại mật khẩu lúc này." }); }
  }

  static async addEmail(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = email.safeParse(req.body?.email);
    if (!parsed.success) { res.status(400).json({ error: "Email không hợp lệ." }); return; }
    try {
      const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!user || user.accountStatus !== "ACTIVE") { res.status(403).json({ error: "Tài khoản không khả dụng." }); return; }
      if (user.email && user.email !== parsed.data) { res.status(409).json({ error: "Tài khoản đã có email khác." }); return; }
      if (!mailReady()) { res.status(503).json({ error: "Chưa cấu hình máy chủ gửi email." }); return; }
      if (!user.email) await prisma.user.update({ where: { id: user.id }, data: { email: parsed.data } });
      const token = await issueToken(user.id, "VERIFY_EMAIL", 30);
      await sendAccountEmail(parsed.data, "verify-email", token);
      res.json({ success: true, message: "Đã gửi liên kết xác thực email." });
    } catch (error: any) { res.status(error.code === "P2002" ? 409 : 503).json({ error: error.code === "P2002" ? "Email đã thuộc tài khoản khác." : "Không thể gửi email xác thực." }); }
  }

  static async changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = z.object({ currentPassword: z.string().optional(), password }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Mật khẩu mới cần ít nhất 8 ký tự gồm chữ và số." }); return; }
    try {
      const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!user?.emailVerifiedAt) { res.status(403).json({ error: "Hãy xác thực email trước khi thiết lập mật khẩu." }); return; }
      if (user.passwordHash && (!parsed.data.currentPassword || !await checkPassword(parsed.data.currentPassword, user.passwordHash))) {
        res.status(401).json({ error: "Mật khẩu hiện tại không đúng." }); return;
      }
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.password) } });
      await prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      res.json({ success: true, message: "Đã cập nhật mật khẩu. Hãy đăng nhập lại." });
    } catch { res.status(500).json({ error: "Không thể đổi mật khẩu lúc này." }); }
  }
  static async register(req: Request, res: Response): Promise<void> {
    const parsed = signup.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Tên, email hoặc mật khẩu không hợp lệ. Mật khẩu cần ít nhất 8 ký tự gồm chữ và số." }); return; }
    if (!mailReady()) { res.status(503).json({ error: "Chưa cấu hình máy chủ gửi email xác thực." }); return; }
    const { email: emailAddress, username, password: plainPassword } = parsed.data;
    try {
      if (await prisma.user.findUnique({ where: { email: emailAddress } })) { res.status(409).json({ error: "Email đã được sử dụng." }); return; }
      const user = await prisma.user.create({ data: { email: emailAddress, username, passwordHash: await hashPassword(plainPassword) } });
      const token = await issueOneTimeToken(user.id, "VERIFY_EMAIL", 30);
      await sendAccountEmail(emailAddress, "verify-email", token);
      res.status(201).json({ success: true, message: "Đã gửi liên kết xác thực đến email của bạn." });
    } catch (error: any) {
      res.status(error.code === "P2002" ? 409 : 503).json({ error: error.code === "P2002" ? "Email đã được sử dụng." : "Không thể hoàn tất đăng ký. Hãy thử lại hoặc gửi lại email xác thực." });
    }
  }

  static async login(req: Request, res: Response): Promise<void> {
    const parsed = signin.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Email hoặc mật khẩu không hợp lệ." }); return; }
    try {
      const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
      if (!user?.passwordHash || !await checkPassword(parsed.data.password, user.passwordHash)) {
        res.status(401).json({ error: "Email hoặc mật khẩu không đúng." }); return;
      }
      if (user.accountStatus !== "ACTIVE") { res.status(403).json({ error: "Tài khoản đã bị khóa." }); return; }
      if (!user.emailVerifiedAt) { res.status(403).json({ error: "Hãy xác thực email trước khi đăng nhập." }); return; }
      res.json(await issueSession(user));
    } catch { res.status(500).json({ error: "Không thể đăng nhập lúc này." }); }
  }
}
