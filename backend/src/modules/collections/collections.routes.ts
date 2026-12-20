import { Router } from "express";
import { authMiddleware } from "../../common/middlewares/auth.middleware";
import { CollectionsController } from "./collections.controller";
import multer from "multer";
import rateLimit from "express-rate-limit";

const router = Router();

router.get("/", CollectionsController.list as any);
router.get("/mine", authMiddleware as any, CollectionsController.mine as any);
router.post("/", authMiddleware as any, CollectionsController.create as any);
router.post("/images", authMiddleware as any, rateLimit({ windowMs: 60_000, limit: 8 }), multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024 }, fileFilter: (_req, file, callback) => callback(null, ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) }).single("image"), CollectionsController.uploadImage as any);
router.get("/:id/manage", authMiddleware as any, CollectionsController.manage as any);
router.post("/:id/artworks", authMiddleware as any, CollectionsController.addArtwork as any);
router.delete("/:id/artworks", authMiddleware as any, CollectionsController.removeArtwork as any);
router.get("/:id", CollectionsController.getById as any);
router.put("/:id", authMiddleware as any, CollectionsController.update as any);
router.delete("/:id", authMiddleware as any, CollectionsController.remove as any);

export default router;
