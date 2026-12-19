import { Prisma } from "@prisma/client";
import { Router, Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { authMiddleware, AuthenticatedRequest } from "../../common/middlewares/auth.middleware";

const router = Router();
const writeLimit = rateLimit({ windowMs: 60_000, limit: 20 });
const handled = (fn: (req: AuthenticatedRequest, res: Response) => Promise<void>) => (req: AuthenticatedRequest, res: Response, next: (error: unknown) => void) => { void fn(req, res).catch(next); };
const visibleArtwork = (id: string) => prisma.artwork.findFirst({ where: { id, archivedAt: null, OR: [{ tokenId: { not: null } }, { status: "DRAFT", tokenId: null }] }, select: { id: true } });
const commentSelect = { id: true, body: true, createdAt: true, userId: true, user: { select: { id: true, username: true, avatarUrl: true } } } as const;

router.get("/artworks/:id", handled(async (req, res) => {
  if (!await visibleArtwork(req.params.id)) { res.status(404).json({ error: "Không tìm thấy tác phẩm." }); return; }
  const [likes, comments, entries] = await Promise.all([
    prisma.artworkLike.count({ where: { artworkId: req.params.id } }),
    prisma.artworkComment.count({ where: { artworkId: req.params.id } }),
    prisma.artworkComment.findMany({ where: { artworkId: req.params.id }, select: commentSelect, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  res.json({ success: true, likes, comments, entries });
}));

router.put("/artworks/:id/like", authMiddleware as any, writeLimit, handled(async (req, res) => {
  if (!await visibleArtwork(req.params.id)) { res.status(404).json({ error: "Không tìm thấy tác phẩm." }); return; }
  await prisma.artworkLike.upsert({ where: { userId_artworkId: { userId: req.user!.userId, artworkId: req.params.id } }, update: {}, create: { userId: req.user!.userId, artworkId: req.params.id } });
  res.json({ success: true, liked: true, likes: await prisma.artworkLike.count({ where: { artworkId: req.params.id } }) });
}));
router.delete("/artworks/:id/like", authMiddleware as any, writeLimit, handled(async (req, res) => {
  await prisma.artworkLike.deleteMany({ where: { userId: req.user!.userId, artworkId: req.params.id } });
  res.json({ success: true, liked: false, likes: await prisma.artworkLike.count({ where: { artworkId: req.params.id } }) });
}));

router.post("/artworks/:id/comments", authMiddleware as any, writeLimit, handled(async (req, res) => {
  const parsed = z.object({ body: z.string().trim().min(1).max(1000) }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Bình luận cần từ 1 đến 1000 ký tự." }); return; }
  if (!await visibleArtwork(req.params.id)) { res.status(404).json({ error: "Không tìm thấy tác phẩm." }); return; }
  const comment = await prisma.artworkComment.create({ data: { artworkId: req.params.id, userId: req.user!.userId, body: parsed.data.body }, select: commentSelect });
  res.status(201).json({ success: true, comment });
}));
router.delete("/artworks/:id/comments/:commentId", authMiddleware as any, writeLimit, handled(async (req, res) => {
  const comment = await prisma.artworkComment.findUnique({ where: { id: req.params.commentId }, select: { artworkId: true, userId: true } });
  if (!comment || comment.artworkId !== req.params.id) { res.status(404).json({ error: "Không tìm thấy bình luận." }); return; }
  if (comment.userId !== req.user!.userId && req.user!.role !== "ADMIN") { res.status(403).json({ error: "Bạn không thể xóa bình luận này." }); return; }
  await prisma.artworkComment.delete({ where: { id: req.params.commentId } });
  res.json({ success: true });
}));

router.get("/artists/:id", handled(async (req, res) => {
  const artist = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true } });
  if (!artist) { res.status(404).json({ error: "Không tìm thấy nghệ sĩ." }); return; }
  res.json({ success: true, followers: await prisma.artistFollow.count({ where: { artistId: req.params.id } }) });
}));
router.put("/artists/:id/follow", authMiddleware as any, writeLimit, handled(async (req, res) => {
  if (req.user!.userId === req.params.id) { res.status(400).json({ error: "Bạn không thể theo dõi chính mình." }); return; }
  const artist = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true } });
  if (!artist) { res.status(404).json({ error: "Không tìm thấy nghệ sĩ." }); return; }
  await prisma.artistFollow.upsert({ where: { followerId_artistId: { followerId: req.user!.userId, artistId: req.params.id } }, update: {}, create: { followerId: req.user!.userId, artistId: req.params.id } });
  res.json({ success: true, following: true, followers: await prisma.artistFollow.count({ where: { artistId: req.params.id } }) });
}));
router.delete("/artists/:id/follow", authMiddleware as any, writeLimit, handled(async (req, res) => {
  await prisma.artistFollow.deleteMany({ where: { followerId: req.user!.userId, artistId: req.params.id } });
  res.json({ success: true, following: false, followers: await prisma.artistFollow.count({ where: { artistId: req.params.id } }) });
}));

router.get("/me/likes", authMiddleware as any, handled(async (req, res) => {
  const parsed = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1), search: z.string().trim().max(200).default("") }).safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "Bộ lọc không hợp lệ." }); return; }
  const { page, search } = parsed.data;
  const limit = 12;
  const artwork: Prisma.ArtworkWhereInput = {
    archivedAt: null, OR: [{ tokenId: { not: null } }, { status: "DRAFT", tokenId: null }],
    ...(search ? { AND: [{ OR: [{ title: { contains: search, mode: "insensitive" } }, { artist: { username: { contains: search, mode: "insensitive" } } }] }] } : {}),
  };
  const where: Prisma.ArtworkLikeWhereInput = { userId: req.user!.userId, artwork };
  const [total, likes] = await Promise.all([
    prisma.artworkLike.count({ where }),
    prisma.artworkLike.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: "desc" }, { artworkId: "asc" }], select: {
      artwork: { select: { id: true, title: true, thumbnailUrl: true, status: true, tokenId: true, price: true,
        artist: { select: { id: true, username: true, walletAddress: true } },
        category: { select: { name: true } }, collection: { select: { name: true } },
      } },
    } }),
  ]);
  res.set("Cache-Control", "private, no-store");
  res.json({ success: true, artworks: likes.map(item => item.artwork), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}));

router.get("/me", authMiddleware as any, handled(async (req, res) => {
  const [likes, follows] = await Promise.all([
    prisma.artworkLike.findMany({ where: { userId: req.user!.userId }, select: { artworkId: true } }),
    prisma.artistFollow.findMany({ where: { followerId: req.user!.userId }, select: { artistId: true } }),
  ]);
  res.json({ success: true, likedArtworkIds: likes.map(item => item.artworkId), followedArtistIds: follows.map(item => item.artistId) });
}));
export default router;
