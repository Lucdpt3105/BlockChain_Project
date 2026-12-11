import { Router } from "express";
import { AuthController } from "./auth.controller";
import { EmailAuthController } from "./email-auth.controller";
import rateLimit from "express-rate-limit";
import { authMiddleware } from "../../common/middlewares/auth.middleware";

const router = Router();
const emailLimit = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false });
const walletLimit = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false });

router.post("/email/register", emailLimit, EmailAuthController.register);
router.post("/email/login", emailLimit, EmailAuthController.login);
router.post("/email/verify", emailLimit, EmailAuthController.verifyEmail);
router.post("/email/resend", emailLimit, EmailAuthController.resendVerification);
router.post("/email/forgot-password", emailLimit, EmailAuthController.forgotPassword);
router.post("/email/reset-password", emailLimit, EmailAuthController.resetPassword);
router.post("/email/add", authMiddleware as any, emailLimit, EmailAuthController.addEmail as any);
router.post("/email/change-password", authMiddleware as any, emailLimit, EmailAuthController.changePassword as any);

router.get("/nonce", walletLimit, AuthController.getNonce);
router.post("/verify", walletLimit, AuthController.verifySignature);
router.post("/link/nonce", authMiddleware as any, walletLimit, AuthController.linkNonce as any);
router.post("/link/verify", authMiddleware as any, walletLimit, AuthController.linkVerify as any);
router.post("/refresh", AuthController.refresh);
router.post("/logout", AuthController.logout);
// No unsigned wallet login, including development.

export default router;

