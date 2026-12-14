import { Router } from "express";
import { authMiddleware, requireRoles } from "../../common/middlewares/auth.middleware";
import { uploadArtworkImage } from "../../common/middlewares/upload.middleware";
import { ArtworksController } from "../artworks/artworks.controller";
import * as admin from "./admin.controller";

const router = Router();
router.use(authMiddleware, requireRoles("ADMIN"));
router.use((_req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
router.get("/overview", admin.adminHandler(admin.overview));
for (const kind of ["users", "artworks", "categories", "collections"] as const) {
  router.get(`/${kind}`, admin.adminHandler(admin.list(kind)));
  router.get(`/${kind}/:id`, admin.adminHandler(admin.get(kind)));
}
router.post("/users", admin.adminHandler(admin.createUser));
router.patch("/users/:id", admin.adminHandler(admin.updateUser));
router.delete("/users/:id", admin.adminHandler(admin.disableUser));
router.post("/categories", admin.adminHandler(admin.createCategory));
router.put("/categories/:id", admin.adminHandler(admin.updateCategory));
router.delete("/categories/:id", admin.adminHandler(admin.deleteCategory));
router.post("/collections", admin.adminHandler(admin.createCollection));
router.put("/collections/:id", admin.adminHandler(admin.updateCollection));
router.delete("/collections/:id", admin.adminHandler(admin.deleteCollection));
router.post("/artworks", uploadArtworkImage.single("image"), ArtworksController.uploadAndPrepareMint);
router.patch("/artworks/:id", admin.adminHandler(admin.updateArtwork));
router.delete("/artworks/:id", admin.adminHandler(admin.archiveArtwork));
router.post("/artworks/:id/restore", admin.adminHandler(admin.restoreArtwork));
export default router;
