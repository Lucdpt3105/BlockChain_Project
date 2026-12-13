import { Request, Response } from "express";
import { ArtworkStatus, Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { getArtNFTContract, provider } from "../../config/blockchain";

export async function marketplaceArtworks(req: Request, res: Response): Promise<void> {
  try {
    const query = req.query;
    const page = Math.max(1, Math.min(10000, Number(query.page) || 1));
    const limit = Math.max(1, Math.min(40, Number(query.limit) || 12));
    const search = typeof query.search === "string" ? query.search.trim().slice(0, 100) : "";
    const status = typeof query.status === "string" ? query.status : "all";
    const sort = typeof query.sort === "string" ? query.sort : "newest";
    const minPrice = query.minPrice === undefined || query.minPrice === "" ? null : Number(query.minPrice);
    const maxPrice = query.maxPrice === undefined || query.maxPrice === "" ? null : Number(query.maxPrice);
    if (!["all", "listed", "unlisted"].includes(status) || !["newest", "oldest", "price_asc", "price_desc", "recent_sale"].includes(sort)
      || [minPrice, maxPrice].some(value => value !== null && (!Number.isFinite(value) || value < 0))
      || (minPrice !== null && maxPrice !== null && minPrice > maxPrice)) {
      res.status(400).json({ error: "Bộ lọc không hợp lệ." }); return;
    }
    const where: Prisma.ArtworkWhereInput = { tokenId: { not: null } };
    if (process.env.STORAGE_MODE === "local" && Number(process.env.CHAIN_ID) === 31337) {
      const nft = getArtNFTContract();
      const code = await provider.getCode(String(nft.target));
      const known = code === "0x" ? [] : await prisma.artwork.findMany({ where: { tokenId: { not: null } }, select: { id: true, tokenId: true, metadataIpfsCid: true } });
      const validIds: string[] = [];
      for (const item of known) {
        try { if (await nft.tokenURI(item.tokenId) === item.metadataIpfsCid) validIds.push(item.id); }
        catch { /* Hardhat may have been restarted; keep historical rows but hide stale tokens. */ }
      }
      where.id = { in: validIds };
    }
    if (query.newOnly === "1") where.createdAt = { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) };
    if (status === "listed" || minPrice !== null || maxPrice !== null) where.status = ArtworkStatus.LISTED;
    else if (status === "unlisted") where.status = { not: ArtworkStatus.LISTED };
    if (typeof query.category === "string" && query.category) where.categoryId = query.category;
    if (typeof query.collection === "string" && query.collection) where.collectionId = query.collection;
    if (minPrice !== null || maxPrice !== null) where.price = { ...(minPrice !== null ? { gte: new Prisma.Decimal(minPrice) } : {}), ...(maxPrice !== null ? { lte: new Prisma.Decimal(maxPrice) } : {}) };
    if (search) {
      const tokenId = /^#?\d+$/.test(search) ? Number(search.replace("#", "")) : null;
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { collection: { name: { contains: search, mode: "insensitive" } } },
        { artist: { username: { contains: search, mode: "insensitive" } } },
        { artist: { walletAddress: { contains: search, mode: "insensitive" } } },
        ...(tokenId !== null && Number.isSafeInteger(tokenId) ? [{ tokenId }] : []),
      ];
    }
    const orderBy: Prisma.ArtworkOrderByWithRelationInput = sort === "price_asc" ? { price: "asc" }
      : sort === "price_desc" ? { price: "desc" } : { createdAt: sort === "oldest" ? "asc" : "desc" };
    const recentIds = sort === "recent_sale" ? (await prisma.artwork.findMany({ where, select: { id: true, createdAt: true, transactions: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 } } }))
      .sort((a, b) => (b.transactions[0]?.createdAt.getTime() || 0) - (a.transactions[0]?.createdAt.getTime() || 0) || b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id))
      .slice((page - 1) * limit, page * limit).map(item => item.id) : null;
    const [total, pageArtworks, categories, collections] = await Promise.all([
      prisma.artwork.count({ where }),
      prisma.artwork.findMany({ where: recentIds ? { id: { in: recentIds } } : where, orderBy: [orderBy, { id: "asc" }], skip: recentIds ? 0 : (page - 1) * limit, take: limit,
        include: { artist: { select: { id: true, username: true, walletAddress: true, avatarUrl: true } }, collection: { select: { id: true, name: true } }, category: { select: { id: true, name: true } } } }),
      prisma.category.findMany({ where: { artworks: { some: { tokenId: { not: null } } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.collection.findMany({ where: { artworks: { some: { tokenId: { not: null } } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    const artworks = recentIds ? pageArtworks.sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id)) : pageArtworks;
    res.json({ success: true, artworks, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)), filters: { categories, collections } });
  } catch (error) {
    res.status(500).json({ error: "Không tải được tác phẩm. Hãy thử lại." });
  }
}
