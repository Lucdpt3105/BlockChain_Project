import { Router } from "express";
import { UsersController } from "./users.controller";
import { authMiddleware, requireRoles } from "../../common/middlewares/auth.middleware";
import { UserRole } from "@prisma/client";

const router = Router();

router.get("/", authMiddleware as any, requireRoles(UserRole.ADMIN), UsersController.listUsers as any);
router.get("/me", authMiddleware as any, UsersController.me as any);
router.delete("/me/wallet", authMiddleware as any, UsersController.unlinkWallet as any);
router.get("/:walletAddress", UsersController.getProfileByAddress);
router.put("/profile", authMiddleware as any, UsersController.updateProfile as any);

export default router;

