import { Response } from "express";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { processArtworkImage } from "../../common/utils/imageProcessor";
import { uploadFileToIPFS, uploadJSONToIPFS } from "../../config/pinata";
import { prisma } from "../../config/prisma";
import { ArtworkStatus } from "@prisma/client";

export class ArtworksController {
  /**
   * Pipeline Xử lý Fullstack Ảnh & Đẩy IPFS:
   * 1. Nhận file ảnh gốc từ Multer
   * 2. Sharp tạo thumbnail nhẹ (WebP) có watermark phục vụ trưng bày trang chủ
   * 3. Tải ảnh gốc chất lượng cao lên IPFS
   * 4. Tạo metadata JSON chuẩn ERC-721 và đẩy lên IPFS
   * 5. Lưu thông tin vào PostgreSQL và trả về metadataUri cho Client đúc NFT
   */
  static async uploadAndPrepareMint(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      if (!req.file) {
        res.status(400).json({ error: "Vui lòng chọn file tranh/ảnh để tải lên." });
        return;
      }

      if (!req.user) {
        res.status(401).json({ error: "Yêu cầu đăng nhập ví trước khi tạo tác phẩm." });
        return;
      }

      const { title, description, price } = req.body;

      if (!title || !price) {
        res.status(400).json({ error: "Tiêu đề và giá bán là bắt buộc." });
        return;
      }

      const numericPrice = parseFloat(price);
      if (isNaN(numericPrice) || numericPrice <= 0) {
        res.status(400).json({ error: "Giá bán phải là số dương lớn hơn 0 ETH." });
        return;
      }

      console.log(`[Upload] Processing artwork "${title}" by ${req.user.walletAddress}...`);

      // 1. Sharp xử lý ảnh thumbnail
      const processed = await processArtworkImage(
        req.file.path,
        req.file.filename
      );

      // 2. Tải ảnh gốc lên IPFS
      const originalIpfsCid = await uploadFileToIPFS(
        req.file.path,
        req.file.originalname
      );

      // 3. Tạo metadata JSON chuẩn ERC-721
      const metadata = {
        name: title,
        description: description || "",
        image: `ipfs://${originalIpfsCid}`,
        external_url: processed.thumbnailUrl,
        attributes: [
          {
            trait_type: "Artist",
            value: req.user.walletAddress,
          },
          {
            trait_type: "Original Filename",
            value: req.file.originalname,
          },
          {
            trait_type: "Created Timestamp",
            value: new Date().toISOString(),
          },
        ],
      };

      // 4. Tải metadata JSON lên IPFS
      const metadataIpfsCid = await uploadJSONToIPFS(metadata, title);
      const metadataUri = `ipfs://${metadataIpfsCid}`;

      // 5. Lưu bản ghi vào PostgreSQL
      const artwork = await prisma.artwork.create({
        data: {
          title,
          description: description || "",
          price: numericPrice,
          thumbnailUrl: processed.thumbnailUrl,
          originalIpfsCid,
          metadataIpfsCid,
          status: ArtworkStatus.PENDING,
          artistId: req.user.userId,
          ownerId: req.user.userId,
        },
        include: {
          artist: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
        },
      });

      console.log(`[Upload] Artwork created successfully with DB ID: ${artwork.id}, Metadata URI: ${metadataUri}`);

      res.status(201).json({
        success: true,
        message: "Tải ảnh và chuẩn bị metadata IPFS thành công!",
        artwork,
        metadataUri,
        metadataIpfsCid,
        originalIpfsCid,
        thumbnailUrl: processed.thumbnailUrl,
      });
    } catch (error: any) {
      console.error("[Upload] Error in uploadAndPrepareMint:", error);
      res.status(500).json({
        error: "Lỗi trong quá trình xử lý ảnh hoặc tải lên IPFS.",
        details: error.message || error,
      });
    }
  }

  /**
   * Cập nhật tokenId sau khi ví người dùng đúc thành công trên blockchain
   */
  static async confirmMinted(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      const { id } = req.params;
      const { tokenId, txHash } = req.body;

      if (!tokenId) {
        res.status(400).json({ error: "tokenId is required." });
        return;
      }

      const updated = await prisma.artwork.update({
        where: { id },
        data: {
          tokenId: parseInt(tokenId, 10),
          status: ArtworkStatus.LISTED,
        },
      });

      res.status(200).json({
        success: true,
        message: "Cập nhật thông tin NFT on-chain thành công!",
        artwork: updated,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * Lấy danh sách tác phẩm hiển thị ngoài trang Gallery/Chợ
   */
  static async getArtworks(req: any, res: Response): Promise<void> {
    try {
      const { status, artist } = req.query;

      const whereClause: any = {};
      if (status) {
        whereClause.status = status as ArtworkStatus;
      }
      if (artist) {
        whereClause.artist = {
          walletAddress: (artist as string).toLowerCase(),
        };
      }

      const artworks = await prisma.artwork.findMany({
        where: whereClause,
        orderBy: { createdAt: "desc" },
        include: {
          artist: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
          owner: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
        },
      });

      res.status(200).json({ success: true, count: artworks.length, artworks });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * Chi tiết 1 tác phẩm
   */
  static async getArtworkById(req: any, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const artwork = await prisma.artwork.findUnique({
        where: { id },
        include: {
          artist: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
          owner: {
            select: { id: true, walletAddress: true, username: true, avatarUrl: true },
          },
          transactions: {
            orderBy: { createdAt: "desc" },
            include: {
              seller: { select: { walletAddress: true, username: true } },
              buyer: { select: { walletAddress: true, username: true } },
            },
          },
        },
      });

      if (!artwork) {
        res.status(404).json({ error: "Không tìm thấy tác phẩm." });
        return;
      }

      res.status(200).json({ success: true, artwork });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}

