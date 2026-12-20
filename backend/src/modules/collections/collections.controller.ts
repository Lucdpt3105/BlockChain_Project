import { Request, Response } from "express";
import { ArtworkStatus, Prisma, UserRole } from "@prisma/client";
import { z } from "zod";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { prisma } from "../../config/prisma";
import { currentMintedArtworkIds } from "../artworks/chainVisible";
import sharp from "sharp";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { uploadFileToIPFS } from "../../config/pinata";

const imageUrl = z.string().trim().max(2048).refine(value => {
  if (!value) return true;
  try { return ["https:", "http:", "ipfs:"].includes(new URL(value).protocol); } catch { return false; }
}, "Địa chỉ ảnh không hợp lệ.").nullable().optional();

const createCollectionSchema = z.object({
  name: z.string().trim().min(3).max(80),
  description: z.string().trim().max(500).optional(),
  avatarUrl: imageUrl,
  coverImageUrl: imageUrl,
});

const updateCollectionSchema = createCollectionSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "Cần có ít nhất một trường để cập nhật."
);

export class CollectionsController {
  static async uploadImage(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.file || !["avatar", "cover"].includes(req.body.kind)) { res.status(400).json({ error: "Chọn ảnh JPG, PNG hoặc WebP và loại ảnh hợp lệ." }); return; }
    const temporary = join(tmpdir(), `krypt-collection-${randomUUID()}.webp`);
    let stored = false;
    try {
      const cover = req.body.kind === "cover";
      await sharp(req.file.buffer, { limitInputPixels: 40_000_000 }).rotate().resize(cover ? 1600 : 400, cover ? 600 : 400, { fit: "cover" }).webp({ quality: 85 }).toFile(temporary);
      stored = true;
      const url = await uploadFileToIPFS(temporary, `collection-${req.body.kind}.webp`);
      res.status(201).json({ success: true, url });
    } catch { res.status(stored ? 503 : 422).json({ error: stored ? "Chưa lưu được ảnh. Vui lòng thử lại." : "Ảnh không hợp lệ hoặc có kích thước quá lớn." }); }
    finally { await fs.unlink(temporary).catch(() => undefined); }
  }

  static async manage(req: AuthenticatedRequest, res: Response): Promise<void> {
    res.setHeader("Cache-Control", "no-store");
    try {
      const collection = await prisma.collection.findUnique({ where: { id: req.params.id } });
      if (!collection) { res.status(404).json({ error: "Không tìm thấy bộ sưu tập." }); return; }
      if (collection.ownerId !== req.user!.userId) { res.status(403).json({ error: "Chỉ tác giả mới được quản lý bộ sưu tập này." }); return; }
      const select = { id: true, title: true, thumbnailUrl: true, tokenId: true, status: true, collectionId: true, ownerId: true } as const;
      const [artworks, availableArtworks] = await Promise.all([
        prisma.artwork.findMany({ where: { collectionId: collection.id, archivedAt: null }, select, orderBy: { createdAt: "desc" } }),
        prisma.artwork.findMany({ where: { artistId: req.user!.userId, collectionId: null, archivedAt: null }, select, orderBy: { createdAt: "desc" } }),
      ]);
      res.json({ success: true, collection: { ...collection, artworks }, availableArtworks });
    } catch { res.status(500).json({ error: "Không tải được bộ sưu tập. Vui lòng thử lại." }); }
  }

  static async mine(req: AuthenticatedRequest, res: Response): Promise<void> {
    res.setHeader("Cache-Control", "no-store");
    try {
      const collections = await prisma.collection.findMany({ where: { ownerId: req.user!.userId }, orderBy: { createdAt: "desc" }, include: { _count: { select: { artworks: true } } } });
      res.json({ success: true, count: collections.length, collections });
    } catch { res.status(500).json({ error: "Không tải được bộ sưu tập." }); }
  }
  static async addArtwork(req: AuthenticatedRequest, res: Response): Promise<void> {
    const artworkId = req.body?.artworkId;
    if (typeof artworkId !== "string" || !artworkId) { res.status(400).json({ error: "artworkId là bắt buộc." }); return; }
    try {
      const [collection, artwork] = await Promise.all([
        prisma.collection.findUnique({ where: { id: req.params.id } }),
        prisma.artwork.findUnique({ where: { id: artworkId } }),
      ]);
      if (!collection || !artwork) { res.status(404).json({ error: "Không tìm thấy bộ sưu tập hoặc tác phẩm." }); return; }
      if (collection.ownerId !== req.user!.userId || artwork.artistId !== req.user!.userId) { res.status(403).json({ error: "Bạn chỉ được thêm tác phẩm do mình sáng tác vào bộ sưu tập của mình." }); return; }
      const updated = await prisma.artwork.updateMany({ where: { id: artwork.id, artistId: req.user!.userId, archivedAt: null, OR: [{ collectionId: null }, { collectionId: collection.id }] }, data: { collectionId: collection.id } });
      if (!updated.count) { res.status(409).json({ error: "Tác phẩm đã thuộc bộ sưu tập khác hoặc đã lưu trữ. Hãy gỡ khỏi bộ cũ trước." }); return; }
      res.json({ success: true, artwork: { ...artwork, collectionId: collection.id } });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  static async removeArtwork(req: AuthenticatedRequest, res: Response): Promise<void> {
    const artworkId = req.body?.artworkId;
    if (typeof artworkId !== "string" || !artworkId) { res.status(400).json({ error: "artworkId là bắt buộc." }); return; }
    try {
      const collection = await prisma.collection.findUnique({ where: { id: req.params.id } });
      if (!collection) { res.status(404).json({ error: "Không tìm thấy bộ sưu tập." }); return; }
      if (collection.ownerId !== req.user!.userId && req.user!.role !== UserRole.ADMIN) { res.status(403).json({ error: "Bạn không có quyền chỉnh sửa bộ sưu tập này." }); return; }
      const result = await prisma.artwork.updateMany({ where: { id: artworkId, collectionId: collection.id }, data: { collectionId: null } });
      if (!result.count) { res.status(404).json({ error: "Tác phẩm không thuộc bộ sưu tập này." }); return; }
      res.status(204).end();
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  static async list(req: Request, res: Response): Promise<void> {
    try {
      const page = Math.max(1, Math.min(10000, Number(req.query.page) || 1));
      const limit = Math.max(1, Math.min(40, Number(req.query.limit) || 12));
      const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
      const nftOnly = req.query.nftOnly === "1";
      const nftIds = nftOnly ? await currentMintedArtworkIds() : [];
      const where: Prisma.CollectionWhereInput = {
        ...(search ? { OR: [{ name: { contains: search, mode: "insensitive" as const } }, { owner: { username: { contains: search, mode: "insensitive" as const } } }] } : {}),
        ...(nftOnly ? { artworks: { some: { id: { in: nftIds }, archivedAt: null } } } : {}),
      };
      const [total, rows] = await Promise.all([
        prisma.collection.count({ where }),
        prisma.collection.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
          include: { owner: { select: { walletAddress: true, username: true, avatarUrl: true } }, artworks: { where: nftOnly ? { id: { in: nftIds }, archivedAt: null } : { archivedAt: null, OR: [{ tokenId: { not: null } }, { tokenId: null, status: ArtworkStatus.DRAFT }] }, select: { thumbnailUrl: true, price: true, status: true }, orderBy: { createdAt: "desc" } } } }),
      ]);
      const collections = rows.map(({ artworks, ...collection }) => {
        const prices = artworks.filter(item => item.status === "LISTED").map(item => item.price);
        const floorPrice = prices.reduce((floor, price) => floor === null || price.lessThan(floor) ? price : floor, null as typeof prices[number] | null);
        return { ...collection, coverImage: collection.coverImageUrl || artworks[0]?.thumbnailUrl || null, artworkCount: artworks.length, floorPrice };
      });
      res.json({ success: true, count: collections.length, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)), collections });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  static async getById(req: Request, res: Response): Promise<void> {
    try {
      const nftIds = req.query.nftOnly === "1" ? await currentMintedArtworkIds() : null;
      const collection = await prisma.collection.findUnique({
        where: { id: req.params.id },
        include: {
          owner: { select: { walletAddress: true, username: true } },
          artworks: { where: nftIds ? { id: { in: nftIds }, archivedAt: null } : { archivedAt: null, OR: [{ tokenId: { not: null } }, { tokenId: null, status: ArtworkStatus.DRAFT }] }, orderBy: { createdAt: "desc" }, select: { id: true, title: true, thumbnailUrl: true, tokenId: true, status: true, price: true, artist: { select: { username: true, walletAddress: true, avatarUrl: true } } } },
        },
      });
      if (!collection) { res.status(404).json({ error: "Không tìm thấy bộ sưu tập." }); return; }
      res.json({ success: true, collection });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  static async create(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = createCollectionSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.issues[0]?.message || "Thông tin bộ sưu tập không hợp lệ." }); return; }
    try {
      const collection = await prisma.collection.create({ data: { ...parsed.data, ownerId: req.user!.userId } });
      res.status(201).json({ success: true, collection });
    } catch (error: any) {
      res.status(error.code === "P2002" ? 409 : 500).json({ error: error.code === "P2002" ? "Tên bộ sưu tập đã tồn tại." : error.message });
    }
  }

  static async update(req: AuthenticatedRequest, res: Response): Promise<void> {
    const parsed = updateCollectionSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.issues[0]?.message || "Thông tin cập nhật không hợp lệ." }); return; }
    try {
      const collection = await prisma.collection.findUnique({ where: { id: req.params.id } });
      if (!collection) { res.status(404).json({ error: "Không tìm thấy bộ sưu tập." }); return; }
      if (collection.ownerId !== req.user!.userId && req.user!.role !== UserRole.ADMIN) { res.status(403).json({ error: "Bạn không có quyền cập nhật bộ sưu tập này." }); return; }
      const updated = await prisma.collection.update({ where: { id: collection.id }, data: parsed.data });
      res.json({ success: true, collection: updated });
    } catch (error: any) {
      res.status(error.code === "P2002" ? 409 : 500).json({ error: error.code === "P2002" ? "Tên bộ sưu tập đã tồn tại." : error.message });
    }
  }

  static async remove(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const collection = await prisma.collection.findUnique({ where: { id: req.params.id } });
      if (!collection) { res.status(404).json({ error: "Không tìm thấy bộ sưu tập." }); return; }
      if (collection.ownerId !== req.user!.userId && req.user!.role !== UserRole.ADMIN) { res.status(403).json({ error: "Bạn không có quyền xóa bộ sưu tập này." }); return; }
      await prisma.collection.delete({ where: { id: collection.id } });
      res.status(204).end();
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}
