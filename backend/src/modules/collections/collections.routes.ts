import { Router } from "express";
import { authMiddleware } from "../../common/middlewares/auth.middleware";
import { CollectionsController } from "./collections.controller";

const router = Router();

router.get("/", CollectionsController.list as any);
router.get("/mine", authMiddleware as any, CollectionsController.mine as any);
router.post("/", authMiddleware as any, CollectionsController.create as any);
router.post("/:id/artworks", authMiddleware as any, CollectionsController.addArtwork as any);
router.delete("/:id/artworks", authMiddleware as any, CollectionsController.removeArtwork as any);
router.get("/:id", CollectionsController.getById as any);
router.put("/:id", authMiddleware as any, CollectionsController.update as any);
router.delete("/:id", authMiddleware as any, CollectionsController.remove as any);

export default router;
