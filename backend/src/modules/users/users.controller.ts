import { Request, Response } from "express";
import { ArtworkStatus } from "@prisma/client";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { prisma } from "../../config/prisma";
import { z } from "zod";
import { publicUser } from "../auth/auth.service";
import { listAvatars, uploadAvatar as saveAvatar } from "../../config/cloudinary";

const profileSchema = z.object({
  username: z.string().trim().min(3).max(40).optional(),
  bio: z.string().trim().max(250).nullable().optional(),
  avatarUrl: z.union([z.string().url().max(1000), z.literal("")]).nullable().optional(),
});

export class UsersController {
  static async avatars(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const cursor = typeof req.query.cursor === "string" && req.query.cursor.length < 500 ? req.query.cursor : undefined;
      res.json({ success: true, ...(await listAvatars(req.user!.userId, cursor)) });
    } catch (error) { res.status(503).json({ error: "Không tải được thư viện avatar Cloudinary." }); }
  }
  static async uploadAvatar(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.file?.buffer) { res.status(400).json({ error: "Hãy chọn ảnh JPG, PNG, WebP hoặc AVIF dưới 4 MB." }); return; }
    try {
      const avatarUrl = await saveAvatar(req.user!.userId, req.file.buffer);
      const updated = await prisma.user.update({ where: { id: req.user!.userId }, data: { avatarUrl } });
      res.json({ success: true, user: publicUser(updated) });
    } catch (error) { res.status(503).json({ error: "Không lưu được avatar lên Cloudinary. Hãy kiểm tra ảnh hoặc cấu hình." }); }
  }
  static async unlinkWallet(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!user) { res.status(404).json({ error: "Không tìm thấy tài khoản." }); return; }
      if (!user.walletAddress) { res.status(409).json({ error: "Tài khoản chưa liên kết ví." }); return; }
      if (!user.passwordHash && !user.firebaseUid) {
        res.status(403).json({ error: "Hãy liên kết email hoặc mật khẩu trước khi gỡ ví để không mất quyền truy cập tài khoản." });
        return;
      }
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { walletAddress: null, walletLinkedAt: null },
      });
      res.json({ success: true, user: publicUser(updated) });
    } catch { res.status(500).json({ error: "Không thể gỡ liên kết ví lúc này." }); }
  }
  static async me(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = await prisma.user.findUnique({ where: { id: req.user!.userId }, include: { _count: { select: { ownedArtworks: true, createdArtworks: true, collections: true } } } });
      if (!user) { res.status(404).json({ error: "Không tìm thấy tài khoản." }); return; }
      const { _count, ...record } = user;
      res.json({ success: true, user: publicUser(record), counts: { owned: _count.ownedArtworks, created: _count.createdArtworks, collections: _count.collections } });
    } catch { res.status(500).json({ error: "Không tải được hồ sơ." }); }
  }
  static async listUsers(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const users = await prisma.user.findMany({
        select: { id: true, walletAddress: true, username: true, role: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      });
      res.json({ success: true, count: users.length, users });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * Lấy thông tin hồ sơ nghệ sĩ / người dùng theo địa chỉ ví
   */
  static async getProfileByAddress(req: Request, res: Response): Promise<void> {
    try {
      const { walletAddress } = req.params;
      const normalizedAddress = walletAddress.toLowerCase();

      const user = await prisma.user.findUnique({
        where: /^0x[a-f0-9]{40}$/.test(normalizedAddress) ? { walletAddress: normalizedAddress } : { id: walletAddress },
        include: {
          createdArtworks: {
            where: { archivedAt: null, OR: [{ tokenId: { not: null } }, { tokenId: null, status: ArtworkStatus.DRAFT }] },
            orderBy: { createdAt: "desc" },
          },
          ownedArtworks: {
            where: { archivedAt: null, tokenId: { not: null } },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!user) {
        res.status(404).json({ error: "Không tìm thấy người dùng." });
        return;
      }

      res.status(200).json({ success: true, user: {
        id: user.id, walletAddress: user.walletAddress, username: user.username,
        bio: user.bio, avatarUrl: user.avatarUrl, createdAt: user.createdAt,
        createdArtworks: user.createdArtworks, ownedArtworks: user.ownedArtworks,
      } });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * Cập nhật thông tin hồ sơ (username, bio, avatar)
   */
  static async updateProfile(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ error: "Yêu cầu đăng nhập." });
        return;
      }

      const parsed = profileSchema.safeParse(req.body);
      if (!parsed.success) { res.status(400).json({ error: "Thông tin hồ sơ không hợp lệ." }); return; }
      const { username, bio, avatarUrl } = parsed.data;

      const updated = await prisma.user.update({
        where: { id: req.user.userId },
        data: {
          username,
          bio,
          avatarUrl: avatarUrl === undefined ? undefined : avatarUrl || null,
        },
      });

      res.status(200).json({ success: true, user: publicUser(updated) });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}

