import { Request, Response } from "express";
import { z } from "zod";
import { firebaseAuth } from "../../config/firebase";
import { sendPasswordResetEmail, sendVerificationEmail } from "./email.service";

const resetRequest = z.object({ email: z.string().trim().email().max(254).toLowerCase() });
const resetResponse = {
  success: true,
  message: "Nếu địa chỉ email này có tài khoản ArtKrypt, bạn sẽ nhận được liên kết đặt lại mật khẩu.",
};
const invalidSession = "Phiên xác thực không hợp lệ hoặc đã hết hạn.";
const invalidTokenCodes = new Set([
  "auth/argument-error", "auth/invalid-argument", "auth/invalid-id-token",
  "auth/id-token-expired", "auth/id-token-revoked", "auth/user-disabled", "auth/user-not-found",
]);

function frontendUrl(): string {
  return (process.env.CLIENT_URL?.trim() || "https://artkrypt.tech").replace(/\/+$/, "");
}

function errorCode(error: unknown): string {
  return error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : "";
}

export class AuthEmailController {
  static async sendVerification(req: Request, res: Response): Promise<void> {
    const token = req.get("Authorization")?.match(/^Bearer (\S{1,10000})$/i)?.[1];
    if (!token) {
      res.status(401).json({ error: invalidSession });
      return;
    }

    try {
      const auth = firebaseAuth();
      const decoded = await auth.verifyIdToken(token, true);
      const user = await auth.getUser(decoded.uid);
      if (user.disabled || !user.email || decoded.email?.toLowerCase() !== user.email.toLowerCase()) {
        res.status(401).json({ error: invalidSession });
        return;
      }
      if (!user.emailVerified) {
        const link = await auth.generateEmailVerificationLink(user.email, { url: frontendUrl() });
        await sendVerificationEmail(user.email, link);
      }
      res.json({ success: true });
    } catch (error) {
      if (invalidTokenCodes.has(errorCode(error))) {
        res.status(401).json({ error: invalidSession });
        return;
      }
      console.error("Auth verification email failed", errorCode(error) || "delivery or configuration error");
      res.status(503).json({ error: "Không thể gửi email xác thực lúc này. Hãy thử lại." });
    }
  }

  static async sendPasswordReset(req: Request, res: Response): Promise<void> {
    const parsed = resetRequest.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Email không hợp lệ." });
      return;
    }

    // Finish the response before Firebase lookup or delivery so neither affects the public result.
    res.status(202).json(resetResponse);
    try {
      const email = parsed.data.email;
      const link = await firebaseAuth().generatePasswordResetLink(email, { url: `${frontendUrl()}/login` });
      await sendPasswordResetEmail(email, link);
    } catch (error) {
      const code = errorCode(error);
      if (code !== "auth/user-not-found") {
        console.error("Auth password reset email failed", code || "delivery or configuration error");
      }
    }
  }
}
