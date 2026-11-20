import { Request, Response } from "express";
import { generateNonce, SiweMessage } from "siwe";
import jwt from "jsonwebtoken";
import { prisma } from "../../config/prisma";

const JWT_SECRET = process.env.JWT_SECRET || "fallback_secret_for_local_dev";

// Lưu trữ nonce tạm thời theo session/memory
const nonces = new Map<string, { nonce: string; expiresAt: number }>();

export class AuthController {
  /**
   * Tạo nonce ngẫu nhiên chuẩn SIWE để client ký
   */
  static getNonce(req: Request, res: Response): void {
    const nonce = generateNonce();
    const expiresAt = Date.now() + 5 * 60 * 1000; // Hết hạn sau 5 phút

    // Gán theo IP hoặc session ID
    const clientKey = req.ip || "default_client";
    nonces.set(clientKey, { nonce, expiresAt });

    res.status(200).json({ nonce });
  }

  /**
   * Xác thực chữ ký ví MetaMask (SIWE) và cấp phát JWT token
   */
  static async verifySignature(req: Request, res: Response): Promise<void> {
    try {
      const { message, signature } = req.body;

      if (!message || !signature) {
        res.status(400).json({ error: "Missing message or signature in request body." });
        return;
      }

      const siweMessage = new SiweMessage(message);
      const fields = await siweMessage.verify({ signature });

      const walletAddress = fields.data.address.toLowerCase();

      // Kiểm tra hoặc tạo người dùng trong PostgreSQL
      let user = await prisma.user.findUnique({
        where: { walletAddress },
      });

      if (!user) {
        user = await prisma.user.create({
          data: {
            walletAddress,
            username: `Artist_${walletAddress.slice(2, 8)}`,
          },
        });
        console.log(`[Auth] New user registered with wallet: ${walletAddress}`);
      }

      // Tạo JWT token
      const token = jwt.sign(
        {
          userId: user.id,
          walletAddress: user.walletAddress,
        },
        JWT_SECRET,
        { expiresIn: "7d" }
      );

      res.status(200).json({
        success: true,
        token,
        user: {
          id: user.id,
          walletAddress: user.walletAddress,
          username: user.username,
          avatarUrl: user.avatarUrl,
        },
      });
    } catch (error: any) {
      console.error("[Auth] Signature verification failed:", error);
      res.status(401).json({
        error: "Signature verification failed",
        details: error.message || error,
      });
    }
  }

  /**
   * Đăng nhập nhanh cho môi trường phát triển cục bộ (Local Dev Demo)
   */
  static async devLogin(req: Request, res: Response): Promise<void> {
    try {
      const { walletAddress } = req.body;
      if (!walletAddress) {
        res.status(400).json({ error: "walletAddress is required" });
        return;
      }

      const normalizedAddress = walletAddress.toLowerCase();

      let user = await prisma.user.findUnique({
        where: { walletAddress: normalizedAddress },
      });

      if (!user) {
        user = await prisma.user.create({
          data: {
            walletAddress: normalizedAddress,
            username: `Artist_${normalizedAddress.slice(2, 8)}`,
          },
        });
      }

      const token = jwt.sign(
        {
          userId: user.id,
          walletAddress: user.walletAddress,
        },
        JWT_SECRET,
        { expiresIn: "7d" }
      );

      res.status(200).json({
        success: true,
        token,
        user,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}

