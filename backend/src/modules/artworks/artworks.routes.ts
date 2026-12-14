import { Router } from "express";
import { ArtworksController } from "./artworks.controller";
import { authMiddleware } from "../../common/middlewares/auth.middleware";
import { uploadArtworkImage } from "../../common/middlewares/upload.middleware";
import { marketplaceArtworks } from "./marketplace.controller";

const router = Router();

// Lấy danh sách tranh/ảnh cho trang chủ Marketplace (Công khai)
router.get("/", ArtworksController.getArtworks);
router.get("/marketplace", marketplaceArtworks);
router.get("/mine", authMiddleware as any, ArtworksController.mine as any);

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

