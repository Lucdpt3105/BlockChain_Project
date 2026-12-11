import { Router } from "express";
import { AuthController } from "./auth.controller";
import { EmailAuthController } from "./email-auth.controller";
import rateLimit from "express-rate-limit";

const router = Router();
const emailLimit = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false });

router.post("/email/register", emailLimit, EmailAuthController.register);
router.post("/email/login", emailLimit, EmailAuthController.login);

router.get("/nonce", AuthController.getNonce);
router.post("/verify", AuthController.verifySignature);
router.post("/refresh", AuthController.refresh);
router.post("/logout", AuthController.logout);
// No unsigned wallet login, including development.

export default router;

