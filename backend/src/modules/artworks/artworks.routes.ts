import { Router } from "express";
import { ArtworksController } from "./artworks.controller";
import { authMiddleware } from "../../common/middlewares/auth.middleware";
import { uploadArtworkImage } from "../../common/middlewares/upload.middleware";
import { marketplaceArtworks } from "./marketplace.controller";

import { VerificationController } from "./verification.controller";
import { requireRoles } from "../../common/middlewares/auth.middleware";
import { UserRole } from "@prisma/client";
import rateLimit from "express-rate-limit";
import multer from "multer";
import path from "path";

const router = Router();
const handled = (fn: any) => (req: any, res: any, next: any) => Promise.resolve(fn(req, res)).catch(next);

// Lấy danh sách tranh/ảnh cho trang chủ Marketplace (Công khai)
router.get("/", ArtworksController.getArtworks);
router.get("/marketplace", marketplaceArtworks);
router.get("/mine", authMiddleware as any, ArtworksController.mine as any);

router.get("/verifications/mine", authMiddleware as any, handled(VerificationController.mine));
router.delete("/verifications/:id", authMiddleware as any, handled(VerificationController.deleteDraft));
router.post("/verifications/check", authMiddleware as any, rateLimit({ windowMs: 60_000, limit: 10 }), uploadArtworkImage.single("image"), handled(VerificationController.check));
router.get("/verifications/:id", authMiddleware as any, handled(VerificationController.get));
router.get("/verifications/:id/preview", authMiddleware as any, handled(VerificationController.preview));
router.post("/verifications/:id/review-request", authMiddleware as any, handled(VerificationController.requestReview));
router.post("/verifications/:id/evidence", authMiddleware as any, multer({ dest: path.resolve(process.cwd(), "private-uploads", "temp"), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_r, file, cb) => cb(null, ["image/png", "image/jpeg", "application/pdf", "image/webp"].includes(file.mimetype)) }).single("file"), handled(VerificationController.evidence));
router.post("/verifications/:id/review", authMiddleware as any, requireRoles(UserRole.ADMIN) as any, handled(VerificationController.review));
router.get("/verifications/admin/queue", authMiddleware as any, requireRoles(UserRole.ADMIN) as any, handled(VerificationController.queue));
router.get("/verifications/admin/:id", authMiddleware as any, requireRoles(UserRole.ADMIN) as any, handled(VerificationController.adminDetail));
router.get("/verifications/:id/evidence/:evidenceId", authMiddleware as any, handled(VerificationController.downloadEvidence));

// Chi tiết tác phẩm (Công khai)
router.get("/:id", ArtworksController.getArtworkById);

// Upload ảnh, nén thumbnail bằng Sharp, đẩy IPFS Pinata và chuẩn bị đúc NFT (Yêu cầu đăng nhập)
router.post(
  "/upload",
  authMiddleware as any,
  uploadArtworkImage.single("image"),
  ArtworksController.uploadAndPrepareMint as any
);

// Xác nhận đã mint xong on-chain
router.post(
  "/:id/confirm-mint",
  authMiddleware as any,
  ArtworksController.confirmMinted as any
);

router.post("/:id/prepare-mint", authMiddleware as any, ArtworksController.prepareMint as any);

router.post("/:id/sync", authMiddleware as any, ArtworksController.syncTransaction as any);

export default router;

