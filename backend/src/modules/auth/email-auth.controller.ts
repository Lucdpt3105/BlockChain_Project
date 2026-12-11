import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { checkPassword, hashPassword, issueOneTimeToken, issueSession } from "./auth.service";
import { mailReady, sendAccountEmail } from "./email.service";

const email = z.string().trim().email().max(254).transform(v => v.toLowerCase());
const password = z.string().min(8).max(128).regex(/[a-z]/i).regex(/\d/);
const signup = z.object({
  email, password,
  username: z.string().trim().min(3).max(40).regex(/^[\p{L}\p{N}_ .-]+$/u),
});
const signin = z.object({ email, password: z.string().min(1).max(128) });

export class EmailAuthController {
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
