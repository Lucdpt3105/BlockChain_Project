import { Router } from "express";
import { UsersController } from "./users.controller";
import { authMiddleware } from "../../common/middlewares/auth.middleware";

const router = Router();

router.get("/:walletAddress", UsersController.getProfileByAddress);
router.put("/profile", authMiddleware as any, UsersController.updateProfile as any);

export default router;

