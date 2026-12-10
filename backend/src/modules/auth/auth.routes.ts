import { Router } from "express";
import { AuthController } from "./auth.controller";

const router = Router();

router.get("/nonce", AuthController.getNonce);
router.post("/verify", AuthController.verifySignature);
router.post("/refresh", AuthController.refresh);
router.post("/logout", AuthController.logout);
// No unsigned wallet login, including development.

export default router;

