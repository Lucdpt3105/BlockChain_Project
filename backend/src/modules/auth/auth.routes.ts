import { Router } from "express";
import { AuthController } from "./auth.controller";
import { AuthEmailController } from "./auth-email.controller";
import { EmailAuthController } from "./email-auth.controller";
import { FirebaseAuthController } from "./firebase-auth.controller";
import { DiscordAuthController } from "./discord-auth.controller";
import rateLimit from "express-rate-limit";
import { authMiddleware } from "../../common/middlewares/auth.middleware";

const router = Router();
const emailLimit = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false });
const emailDeliveryLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Bạn gửi quá nhiều yêu cầu email. Hãy chờ một lúc rồi thử lại." },
});
const walletLimit = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false });

router.post("/send-verification", emailDeliveryLimit, AuthEmailController.sendVerification);
router.post("/send-password-reset", emailDeliveryLimit, AuthEmailController.sendPasswordReset);
router.post("/firebase/exchange", emailLimit, FirebaseAuthController.exchange);
router.post("/email/prepare", emailLimit, FirebaseAuthController.prepareEmail);
router.post("/email/send", emailDeliveryLimit, AuthEmailController.sendIdentityVerification);
router.post("/email/complete", emailLimit, FirebaseAuthController.completeEmail);
router.post("/discord/authorize", emailLimit, DiscordAuthController.authorize);
router.post("/discord/exchange", emailLimit, DiscordAuthController.exchange);
router.post("/firebase/link", authMiddleware as any, emailLimit, FirebaseAuthController.link as any);
router.post("/legacy/login", emailLimit, EmailAuthController.login);

router.get("/nonce", walletLimit, AuthController.getNonce);
router.post("/verify", walletLimit, AuthController.verifySignature);
router.post("/link/nonce", authMiddleware as any, walletLimit, AuthController.linkNonce as any);
router.post("/link/verify", authMiddleware as any, walletLimit, AuthController.linkVerify as any);
router.post("/refresh", AuthController.refresh);
router.post("/logout", AuthController.logout);
// No unsigned wallet login, including development.

export default router;

