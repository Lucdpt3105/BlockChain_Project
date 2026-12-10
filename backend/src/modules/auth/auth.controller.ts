import { createHash, randomBytes } from "crypto";
import { Request, Response } from "express";
import { generateNonce, SiweMessage } from "siwe";
import jwt from "jsonwebtoken";
import { prisma } from "../../config/prisma";
import { jwtSecret } from "../../config/security";

const accessTokenLifetime = "15m";
const refreshTokenLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const nonces = new Map<string, number>();

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function accessTokenFor(user: { id: string; walletAddress: string; role: string }): string {
  return jwt.sign(
    { userId: user.id, walletAddress: user.walletAddress, role: user.role },
    jwtSecret,
    { expiresIn: accessTokenLifetime }
  );
}

async function issueRefreshToken(userId: string): Promise<string> {
  const rawToken = randomBytes(48).toString("base64url");
  const expiresAt = new Date(Date.now() + refreshTokenLifetimeMs);
  await prisma.$transaction([
    prisma.refreshToken.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } }),
    prisma.refreshToken.create({ data: { tokenHash: hashToken(rawToken), userId, expiresAt } }),
  ]);
  return rawToken;
}

export class AuthController {
  static getNonce(_req: Request, res: Response): void {
    for (const [nonce, expires] of nonces) if (expires < Date.now()) nonces.delete(nonce);
    if (nonces.size >= 10000) {
      res.status(429).json({ error: "Hãy thử lại sau." });
      return;
    }
    const nonce = generateNonce();
    nonces.set(nonce, Date.now() + 300000);
    res.json({ nonce });
  }

  static async verifySignature(req: Request, res: Response): Promise<void> {
    try {
      const { message, signature, intent, username } = req.body;
      if (typeof message !== "string" || typeof signature !== "string") throw new Error("Thiếu chữ ký ví.");
      if (intent !== undefined && intent !== "login" && intent !== "register") throw new Error("Thao tác không hợp lệ.");
      if (intent === "register" && (typeof username !== "string" || !/^[\p{L}\p{N}_ .-]{3,40}$/u.test(username.trim()))) {
        res.status(400).json({ error: "Tên hiển thị phải có 3–40 ký tự hợp lệ." });
        return;
      }

      const siwe = new SiweMessage(message);
      const expires = nonces.get(siwe.nonce);
      // Consume before asynchronous verification so a challenge cannot be replayed.
      nonces.delete(siwe.nonce);
      if (!expires || expires < Date.now()) throw new Error("Phiên ký đã hết hạn. Hãy kết nối lại.");

      const origin = new URL(process.env.CLIENT_URL || "http://127.0.0.1:3000");
      if (siwe.uri !== origin.origin || siwe.chainId !== Number(process.env.CHAIN_ID || 31337)) {
        throw new Error("Sai nguồn hoặc mạng ký.");
      }
      const result = await siwe.verify({ signature, nonce: siwe.nonce, domain: origin.host });
      if (!result.success) throw new Error("Chữ ký không hợp lệ.");

      const walletAddress = result.data.address.toLowerCase();
      let user = await prisma.user.findUnique({ where: { walletAddress } });
      if (intent === "register" && user) {
        res.status(409).json({ error: "Ví này đã được đăng ký. Hãy đăng nhập." });
        return;
      }
      if (intent !== "register" && !user) {
        res.status(404).json({ error: "Ví này chưa được đăng ký. Hãy tạo tài khoản." });
        return;
      }
      if (!user) user = await prisma.user.create({ data: { walletAddress, username: username.trim() } });
      const token = accessTokenFor(user);
      const refreshToken = await issueRefreshToken(user.id);
      res.json({ success: true, token, refreshToken, user });
    } catch (error) {
      res.status(401).json({ error: error instanceof Error ? error.message : "Không xác thực được ví." });
    }
  }

  static async refresh(req: Request, res: Response): Promise<void> {
    try {
      const rawToken = req.body?.refreshToken;
      if (typeof rawToken !== "string" || rawToken.length < 32) throw new Error("Refresh token không hợp lệ.");
      const tokenHash = hashToken(rawToken);
      const stored = await prisma.refreshToken.findUnique({ where: { tokenHash }, include: { user: true } });
      if (!stored || stored.revokedAt || stored.expiresAt <= new Date()) throw new Error("Phiên đăng nhập đã hết hạn.");

      const nextRawToken = randomBytes(48).toString("base64url");
      const nextExpiresAt = new Date(Date.now() + refreshTokenLifetimeMs);
      await prisma.$transaction(async (tx) => {
        const claimed = await tx.refreshToken.updateMany({
          where: { id: stored.id, revokedAt: null, expiresAt: { gt: new Date() } },
          data: { revokedAt: new Date() },
        });
        if (claimed.count !== 1) throw new Error("Refresh token đã được sử dụng.");
        await tx.refreshToken.create({
          data: { tokenHash: hashToken(nextRawToken), userId: stored.userId, expiresAt: nextExpiresAt },
        });
      });

      res.json({ success: true, token: accessTokenFor(stored.user), refreshToken: nextRawToken, user: stored.user });
    } catch (error) {
      res.status(401).json({ error: error instanceof Error ? error.message : "Không làm mới được phiên đăng nhập." });
    }
  }

  static async logout(req: Request, res: Response): Promise<void> {
    const rawToken = req.body?.refreshToken;
    if (typeof rawToken === "string") {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(rawToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    res.status(204).end();
  }
}
