import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { checkPassword, issueSession } from "./auth.service";

const schema = z.object({ email: z.string().trim().email().max(254).transform(value => value.toLowerCase()), password: z.string().min(1).max(128) });

export class EmailAuthController {
  // Existing email users prove their old password, then explicitly link Firebase in Profile.
  static async login(req: Request, res: Response): Promise<void> {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Email hoặc mật khẩu không hợp lệ." }); return; }
    try {
      const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
      if (!user?.passwordHash || user.firebaseUid || !await checkPassword(parsed.data.password, user.passwordHash)) {
        res.status(401).json({ error: "Email hoặc mật khẩu không đúng." }); return;
      }
      if (user.accountStatus !== "ACTIVE") { res.status(403).json({ error: "Tài khoản đã bị khóa." }); return; }
      if (!user.emailVerifiedAt) { res.status(403).json({ error: "Tài khoản cũ chưa xác thực email. Hãy liên hệ quản trị viên để chuyển đổi an toàn." }); return; }
      res.json(await issueSession(user));
    } catch { res.status(500).json({ error: "Không thể đăng nhập tài khoản cũ lúc này." }); }
  }
}
