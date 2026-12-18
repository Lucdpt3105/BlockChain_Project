import { Router } from "express";
import { UsersController } from "./users.controller";
import { authMiddleware, requireRoles } from "../../common/middlewares/auth.middleware";
import { UserRole } from "@prisma/client";
import multer from "multer";
import rateLimit from "express-rate-limit";

const router = Router();

router.get("/", authMiddleware as any, requireRoles(UserRole.ADMIN), UsersController.listUsers as any);
router.get("/me", authMiddleware as any, UsersController.me as any);
router.get("/me/avatars", authMiddleware as any, UsersController.avatars as any);
router.post("/me/avatar", authMiddleware as any, rateLimit({ windowMs: 60_000, limit: 8 }), multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024 }, fileFilter: (_req, file, callback) => callback(null, ["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.mimetype)) }).single("image"), UsersController.uploadAvatar as any);
router.delete("/me/wallet", authMiddleware as any, UsersController.unlinkWallet as any);
router.get("/:walletAddress", UsersController.getProfileByAddress);
router.put("/profile", authMiddleware as any, UsersController.updateProfile as any);

export default router;

