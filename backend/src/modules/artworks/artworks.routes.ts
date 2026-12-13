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

// Lấy danh sách tranh/ảnh cho trang chủ Marketplace (Công khai)
router.get("/", ArtworksController.getArtworks);
router.get("/marketplace", marketplaceArtworks);
router.get("/mine", authMiddleware as any, ArtworksController.mine as any);
router.delete("/mine/:id", authMiddleware as any, ArtworksController.deleteDraft as any);
router.get("/categories", ArtworksController.categories as any);
router.get("/verifications/mine", authMiddleware as any, VerificationController.mine as any);
router.delete("/verifications/:id", authMiddleware as any, VerificationController.deleteDraft as any);
router.post("/verifications/check", authMiddleware as any, rateLimit({ windowMs: 60_000, limit: 10 }), uploadArtworkImage.single("image"), VerificationController.check as any);
router.get("/verifications/:id", authMiddleware as any, VerificationController.get as any);
router.get("/verifications/:id/preview", authMiddleware as any, VerificationController.preview as any);
router.post("/verifications/:id/review-request", authMiddleware as any, VerificationController.requestReview as any);
router.post("/verifications/:id/evidence", authMiddleware as any, multer({ dest: path.resolve(process.cwd(), "private-uploads", "temp"), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_r, file, cb) => cb(null, ["image/png", "image/jpeg", "application/pdf", "image/webp"].includes(file.mimetype)) }).single("file"), VerificationController.evidence as any);
router.post("/verifications/:id/review", authMiddleware as any, requireRoles(UserRole.ADMIN) as any, VerificationController.review as any);
router.get("/verifications/admin/queue", authMiddleware as any, requireRoles(UserRole.ADMIN) as any, VerificationController.queue as any);
router.get("/verifications/admin/:id", authMiddleware as any, requireRoles(UserRole.ADMIN) as any, VerificationController.adminDetail as any);
router.get("/verifications/:id/evidence/:evidenceId", authMiddleware as any, VerificationController.downloadEvidence as any);

// Chi tiết tác phẩm (Công khai)
router.get("/:id", ArtworksController.getArtworkById);

// Upload ảnh, nén thumbnail bằng Sharp, đẩy IPFS Pinata và chuẩn bị đúc NFT (Yêu cầu đăng nhập)
router.post(
  "/upload",
  authMiddleware as any,
  uploadArtworkImage.single("image"),
  ArtworksController.uploadAndPrepareMint as any
);
router.get("/:id/mint-context", authMiddleware as any, ArtworksController.mintContext as any);
router.post("/:id/declaration", authMiddleware as any, ArtworksController.signDeclaration as any);
router.post("/:id/mint-authorization", authMiddleware as any, ArtworksController.mintAuthorization as any);

// Xác nhận đã mint xong on-chain
router.post(
  "/:id/confirm-mint",
  authMiddleware as any,
  ArtworksController.confirmMinted as any
);

router.post("/:id/sync", authMiddleware as any, ArtworksController.syncTransaction as any);

export default router;

