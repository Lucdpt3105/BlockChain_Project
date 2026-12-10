import { Request, Response } from "express";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { prisma } from "../../config/prisma";

export class UsersController {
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
        where: { walletAddress: normalizedAddress },
        include: {
          createdArtworks: {
            orderBy: { createdAt: "desc" },
          },
          ownedArtworks: {
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!user) {
        res.status(404).json({ error: "Không tìm thấy người dùng." });
        return;
      }

      res.status(200).json({ success: true, user });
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

      const { username, bio, avatarUrl } = req.body;

      const updated = await prisma.user.update({
        where: { id: req.user.userId },
        data: {
          username: username || undefined,
          bio: bio || undefined,
          avatarUrl: avatarUrl || undefined,
        },
      });

      res.status(200).json({ success: true, user: updated });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}

