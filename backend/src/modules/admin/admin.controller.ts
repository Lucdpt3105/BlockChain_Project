import { Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { categorySchema, collectionSchema, createUserSchema, listSchema, updateArtworkSchema, updateUserSchema } from "./admin.validation";

class AdminError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// Explicit projection: credentials and identity-provider identifiers never leave this API.
const userSelect = { id: true, username: true, email: true, walletAddress: true, bio: true, role: true, accountStatus: true, createdAt: true } as const;
const personSelect = { id: true, username: true, walletAddress: true } as const;
const artworkInclude = { artist: { select: personSelect }, owner: { select: personSelect }, category: true, collection: { select: { id: true, name: true, ownerId: true } } } as const;
type Handler = (req: AuthenticatedRequest, res: Response) => Promise<void>;
export const adminHandler = (handler: Handler) => async (req: AuthenticatedRequest, res: Response, _next: NextFunction) => {
  try { await handler(req, res); }
  catch (error) {
    if (error instanceof z.ZodError) { res.status(400).json({ error: "Dữ liệu không hợp lệ. Kiểm tra độ dài, định dạng và các trường được phép.", fields: error.flatten().fieldErrors }); return; }
    if (error instanceof AdminError) { res.status(error.status).json({ error: error.message }); return; }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      const messages: Record<string, [number, string]> = {
        P2002: [409, "Tên, slug hoặc địa chỉ ví đã tồn tại."],
        P2025: [404, "Không tìm thấy bản ghi."],
        P2003: [409, "Bản ghi liên quan không còn tồn tại hoặc vẫn đang được sử dụng."],
        P2034: [409, "Dữ liệu vừa thay đổi. Hãy tải lại và thử lại."],
      };
      if (messages[error.code]) { const [status, message] = messages[error.code]; res.status(status).json({ error: message }); return; }
    }
    console.error("[Admin]", error);
    res.status(500).json({ error: "Không thể xử lý thao tác quản trị. Hãy thử lại." });
  }
};

export const overview: Handler = async (_req, res) => {
  const [users, disabledUsers, artworks, archivedArtworks, categories, collections] = await Promise.all([
    prisma.user.count(), prisma.user.count({ where: { accountStatus: "DISABLED" } }),
    prisma.artwork.count(), prisma.artwork.count({ where: { archivedAt: { not: null } } }),
    prisma.category.count(), prisma.collection.count(),
  ]);
  res.json({ success: true, counts: { users, disabledUsers, artworks, archivedArtworks, categories, collections } });
};

export const list = (kind: "users" | "artworks" | "categories" | "collections"): Handler => async (req, res) => {
  const { page, limit, search, status } = listSchema.parse(req.query);
  const allowed = kind === "users" ? ["all", "ACTIVE", "DISABLED", "ADMIN", "USER"] : kind === "artworks" ? ["all", "visible", "archived"] : ["all"];
  if (!allowed.includes(status)) throw new AdminError(400, "Bộ lọc không hợp lệ.");
  const contains = { contains: search, mode: "insensitive" as const };
  const paging = { skip: (page - 1) * limit, take: limit, orderBy: [{ createdAt: "desc" as const }, { id: "asc" as const }] };
  let rows: unknown[], total: number;
  if (kind === "users") {
    const where: Prisma.UserWhereInput = {
      ...(search ? { OR: [{ username: contains }, { email: contains }, { walletAddress: contains }] } : {}),
      ...(["ACTIVE", "DISABLED"].includes(status) ? { accountStatus: status } : {}),
      ...(["USER", "ADMIN"].includes(status) ? { role: status as "USER" | "ADMIN" } : {}),
    };
    [rows, total] = await Promise.all([prisma.user.findMany({ where, ...paging, select: userSelect }), prisma.user.count({ where })]);
  } else if (kind === "artworks") {
    const where: Prisma.ArtworkWhereInput = { ...(search ? { title: contains } : {}), ...(status === "visible" ? { archivedAt: null } : status === "archived" ? { archivedAt: { not: null } } : {}) };
    [rows, total] = await Promise.all([prisma.artwork.findMany({ where, ...paging, include: artworkInclude }), prisma.artwork.count({ where })]);
  } else if (kind === "categories") {
    const where = search ? { OR: [{ name: contains }, { slug: contains }] } : {};
    [rows, total] = await Promise.all([prisma.category.findMany({ where, ...paging, include: { _count: { select: { artworks: true } } } }), prisma.category.count({ where })]);
  } else {
    const where = search ? { OR: [{ name: contains }, { owner: { username: contains } }] } : {};
    [rows, total] = await Promise.all([prisma.collection.findMany({ where, ...paging, include: { owner: { select: personSelect }, _count: { select: { artworks: true } } } }), prisma.collection.count({ where })]);
  }
  res.json({ success: true, rows, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
};

export const get = (kind: "users" | "artworks" | "categories" | "collections"): Handler => async (req, res) => {
  const where = { id: req.params.id };
  const record = kind === "users" ? await prisma.user.findUnique({ where, select: userSelect })
    : kind === "artworks" ? await prisma.artwork.findUnique({ where, include: artworkInclude })
    : kind === "categories" ? await prisma.category.findUnique({ where })
    : await prisma.collection.findUnique({ where, include: { owner: { select: personSelect }, _count: { select: { artworks: true } } } });
  if (!record) throw new AdminError(404, "Không tìm thấy bản ghi.");
  res.json({ success: true, record });
};

export const createUser: Handler = async (req, res) => {
  const data = createUserSchema.parse(req.body);
  const record = await prisma.user.create({ data, select: userSelect });
  res.status(201).json({ success: true, record });
};

async function changeUser(req: AuthenticatedRequest, data: z.infer<typeof updateUserSchema>) {
  return prisma.$transaction(async tx => {
    // Serialize role/status changes, including requests from different admins.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7821401)`;
    const actor = await tx.user.findUnique({ where: { id: req.user!.userId } });
    if (!actor || actor.role !== "ADMIN" || actor.accountStatus !== "ACTIVE") throw new AdminError(403, "Quyền quản trị không còn hiệu lực.");
    const target = await tx.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw new AdminError(404, "Không tìm thấy tài khoản.");
    const role = data.role ?? target.role;
    const accountStatus = data.accountStatus ?? target.accountStatus;
    if (target.id === actor.id && (role !== "ADMIN" || accountStatus !== "ACTIVE")) throw new AdminError(409, "Bạn không thể tự khóa hoặc tự hạ quyền tài khoản đang đăng nhập.");
    if (target.role === "ADMIN" && target.accountStatus === "ACTIVE" && (role !== "ADMIN" || accountStatus !== "ACTIVE")) {
      if (await tx.user.count({ where: { role: "ADMIN", accountStatus: "ACTIVE" } }) <= 1) throw new AdminError(409, "Cần giữ ít nhất một quản trị viên đang hoạt động.");
    }
    const invalidate = target.role !== role || target.accountStatus !== accountStatus;
    const record = await tx.user.update({ where: { id: target.id }, data: { ...data, ...(invalidate ? { authVersion: { increment: 1 } } : {}) }, select: userSelect });
    if (invalidate) {
      await tx.refreshToken.updateMany({ where: { userId: target.id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.authToken.deleteMany({ where: { userId: target.id } });
    }
    return record;
  });
}
export const updateUser: Handler = async (req, res) => { res.json({ success: true, record: await changeUser(req, updateUserSchema.parse(req.body)) }); };
export const disableUser: Handler = async (req, res) => { await changeUser(req, { accountStatus: "DISABLED" }); res.status(204).end(); };

export const createCategory: Handler = async (req, res) => {
  const record = await prisma.category.create({ data: categorySchema.parse(req.body) });
  res.status(201).json({ success: true, record });
};
export const updateCategory: Handler = async (req, res) => {
  const record = await prisma.category.update({ where: { id: req.params.id }, data: categorySchema.parse(req.body) });
  res.json({ success: true, record });
};
export const deleteCategory: Handler = async (req, res) => {
  // FK SET NULL preserves artworks when removing a taxonomy entry.
  await prisma.category.delete({ where: { id: req.params.id } });
  res.status(204).end();
};
export const createCollection: Handler = async (req, res) => {
  const record = await prisma.collection.create({ data: { ...collectionSchema.parse(req.body), ownerId: req.user!.userId } });
  res.status(201).json({ success: true, record });
};
export const updateCollection: Handler = async (req, res) => {
  const record = await prisma.collection.update({ where: { id: req.params.id }, data: collectionSchema.parse(req.body) });
  res.json({ success: true, record });
};
export const deleteCollection: Handler = async (req, res) => {
  await prisma.collection.delete({ where: { id: req.params.id } });
  res.status(204).end();
};
export const updateArtwork: Handler = async (req, res) => {
  const data = updateArtworkSchema.parse(req.body);
  const record = await prisma.$transaction(async tx => {
    const artwork = await tx.artwork.findUnique({ where: { id: req.params.id } });
    if (!artwork) throw new AdminError(404, "Không tìm thấy tác phẩm.");
    if (data.categoryId && !await tx.category.findUnique({ where: { id: data.categoryId } })) throw new AdminError(400, "Danh mục không tồn tại.");
    if (data.collectionId) {
      const collection = await tx.collection.findUnique({ where: { id: data.collectionId } });
      if (!collection || collection.ownerId !== artwork.artistId) throw new AdminError(400, "Chọn bộ sưu tập thuộc tác giả của tác phẩm.");
    }
    // Only website display fields. NFT metadata, ownership, price and chain status are immutable here.
    return tx.artwork.update({ where: { id: artwork.id }, data, include: artworkInclude });
  });
  res.json({ success: true, record });
};
export const archiveArtwork: Handler = async (req, res) => {
  await prisma.artwork.update({ where: { id: req.params.id }, data: { archivedAt: new Date() } });
  res.status(204).end();
};
export const restoreArtwork: Handler = async (req, res) => {
  const record = await prisma.artwork.update({ where: { id: req.params.id }, data: { archivedAt: null } });
  res.json({ success: true, record });
};
