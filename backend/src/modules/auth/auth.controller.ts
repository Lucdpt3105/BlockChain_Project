import { createHash, randomBytes } from "crypto";
import { Request, Response } from "express";
import { generateNonce, SiweMessage } from "siwe";
import { prisma } from "../../config/prisma";
import { accessTokenFor as hybridAccessTokenFor, publicUser } from "./auth.service";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { z } from "zod";
import { prepareEmailVerification } from "./email-verification.service";

const refreshTokenLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const nonces = new Map<string, { expiresAt: number; purpose: "LOGIN" | "LINK"; userId?: string }>();

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const accessTokenFor = hybridAccessTokenFor;

function parseSignedMessage(message: string, res: Response): SiweMessage | null {
  try { return new SiweMessage(message); }
  catch {
    res.status(400).json({ error: "Thông điệp ký ví không đúng định dạng SIWE. Hãy tải lại trang rồi thử lại." });
    return null;
  }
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
    for (const [nonce, challenge] of nonces) if (challenge.expiresAt < Date.now()) nonces.delete(nonce);
    if (nonces.size >= 10000) {
      res.status(429).json({ error: "Hãy thử lại sau." });
      return;
    }
    const nonce = generateNonce();
    nonces.set(nonce, { expiresAt: Date.now() + 300000, purpose: "LOGIN" });
    res.json({ nonce });
  }

  static linkNonce(req: AuthenticatedRequest, res: Response): void {
    for (const [nonce, challenge] of nonces) if (challenge.expiresAt < Date.now()) nonces.delete(nonce);
    if (nonces.size >= 10000) { res.status(429).json({ error: "Hãy thử lại sau." }); return; }
    const nonce = generateNonce();
    nonces.set(nonce, { expiresAt: Date.now() + 300000, purpose: "LINK", userId: req.user!.userId });
    res.json({ success: true, nonce });
  }

  static async linkVerify(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { message, signature } = req.body || {};
      if (typeof message !== "string" || typeof signature !== "string") { res.status(400).json({ error: "Thiếu chữ ký ví." }); return; }
      const siwe = parseSignedMessage(message, res);
      if (!siwe) return;
      const challenge = nonces.get(siwe.nonce);
      nonces.delete(siwe.nonce);
      if (!challenge || challenge.purpose !== "LINK" || challenge.userId !== req.user!.userId || challenge.expiresAt < Date.now()) { res.status(401).json({ error: "Phiên liên kết ví đã hết hạn." }); return; }
      const origin = new URL(process.env.CLIENT_URL || "http://127.0.0.1:3000");
      if (siwe.uri !== origin.origin || siwe.chainId !== Number(process.env.CHAIN_ID || 31337)) { res.status(401).json({ error: "Sai nguồn hoặc mạng ký." }); return; }
      const verified = await siwe.verify({ signature, nonce: siwe.nonce, domain: origin.host });
      if (!verified.success) { res.status(401).json({ error: "Chữ ký ví không hợp lệ." }); return; }
      const walletAddress = verified.data.address.toLowerCase();
      const owner = await prisma.user.findUnique({ where: { walletAddress } });
      if (owner && owner.id !== req.user!.userId) { res.status(409).json({ error: "Ví này đã liên kết với tài khoản khác." }); return; }
      const user = await prisma.user.findUnique({ where: { id: req.user!.userId } });
      if (!user || user.accountStatus !== "ACTIVE") { res.status(403).json({ error: "Tài khoản không khả dụng." }); return; }
      if (user.walletAddress && user.walletAddress !== walletAddress) { res.status(409).json({ error: "Tài khoản đã liên kết ví khác." }); return; }
      const linked = await prisma.user.update({ where: { id: user.id }, data: { walletAddress, walletLinkedAt: user.walletLinkedAt || new Date() } });
      res.json({ success: true, token: accessTokenFor(linked), user: publicUser(linked) });
    } catch (error: any) {
      res.status(error.code === "P2002" ? 409 : 401).json({ error: error.code === "P2002" ? "Ví này đã liên kết với tài khoản khác." : "Không thể xác thực quyền sở hữu ví." });
    }
  }

  static async verifySignature(req: Request, res: Response): Promise<void> {
    try {
      const { message, signature, intent, username, email } = req.body;
      if (typeof message !== "string" || typeof signature !== "string") throw new Error("Thiếu chữ ký ví.");
      if (intent !== undefined && intent !== "login" && intent !== "register") throw new Error("Thao tác không hợp lệ.");
      if (intent === "register" && (typeof username !== "string" || !/^[\p{L}\p{N}_ .-]{3,40}$/u.test(username.trim()))) {
        res.status(400).json({ error: "Tên hiển thị phải có 3–40 ký tự hợp lệ." });
        return;
      }

      const siwe = parseSignedMessage(message, res);
      if (!siwe) return;
      const challenge = nonces.get(siwe.nonce);
      // Consume before asynchronous verification so a challenge cannot be replayed.
      nonces.delete(siwe.nonce);
      if (!challenge || challenge.purpose !== "LOGIN" || challenge.expiresAt < Date.now()) throw new Error("Phiên ký đã hết hạn. Hãy kết nối lại.");

      const origin = new URL(process.env.CLIENT_URL || "http://127.0.0.1:3000");
      if (siwe.uri !== origin.origin || siwe.chainId !== Number(process.env.CHAIN_ID || 31337)) {
        throw new Error("Sai nguồn hoặc mạng ký.");
      }
      const result = await siwe.verify({ signature, nonce: siwe.nonce, domain: origin.host });
      if (!result.success) throw new Error("Chữ ký không hợp lệ.");

      const walletAddress = result.data.address.toLowerCase();
      let user = await prisma.user.findUnique({ where: { walletAddress } });
      if (user && user.accountStatus !== "ACTIVE") { res.status(403).json({ error: "Tài khoản đã bị khóa." }); return; }
      if (!user?.emailVerifiedAt) {
        const parsedEmail = z.string().trim().email().max(254).transform(value => value.toLowerCase()).safeParse(user?.email || email);
        if (!parsedEmail.success) { res.status(202).json({ success: false, requiresEmail: true, error: "Nhập email để tạo tài khoản bằng ví và nhận liên kết xác thực." }); return; }
        if (user && !user.email) {
          const owner = await prisma.user.findUnique({ where: { email: parsedEmail.data } });
          if (owner && owner.id !== user.id) { res.status(409).json({ error: "Ví đã có hồ sơ riêng. Hãy dùng email khác hoặc liên hệ hỗ trợ để hợp nhất dữ liệu." }); return; }
          await prisma.user.update({ where: { id: user.id }, data: { email: parsedEmail.data } });
        }
        res.status(202).json(await prepareEmailVerification(parsedEmail.data, { walletAddress }, typeof username === "string" ? username.trim() : undefined));
        return;
      }
      const token = accessTokenFor(user);
      const refreshToken = await issueRefreshToken(user.id);
      res.json({ success: true, token, refreshToken, user: publicUser(user) });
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
      if (!stored || stored.revokedAt || stored.expiresAt <= new Date() || stored.user.accountStatus !== "ACTIVE") throw new Error("Phiên đăng nhập đã hết hạn.");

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

      res.json({ success: true, token: accessTokenFor(stored.user), refreshToken: nextRawToken, user: publicUser(stored.user) });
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
