import { Router } from "express";
import { AuthController } from "./auth.controller";

const router = Router();

router.get("/nonce", AuthController.getNonce);
router.post("/verify", AuthController.verifySignature);
router.post("/dev-login", AuthController.devLogin);

export default router;

