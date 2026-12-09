import { Request, Response } from "express";
import { generateNonce, SiweMessage } from "siwe";
import jwt from "jsonwebtoken";
import { prisma } from "../../config/prisma";
import { jwtSecret } from "../../config/security";

const nonces = new Map<string, number>();
export class AuthController {
  static getNonce(_req: Request, res: Response): void {
    for (const [nonce, expires] of nonces) if (expires < Date.now()) nonces.delete(nonce);
    if (nonces.size >= 10000) { res.status(429).json({ error: "Hãy thử lại sau." }); return; }
    const nonce = generateNonce();
    nonces.set(nonce, Date.now() + 300000);
    res.json({ nonce });
  }
  static async verifySignature(req: Request, res: Response): Promise<void> {
    try {
      const { message, signature } = req.body;
      if (typeof message !== "string" || typeof signature !== "string") throw new Error("Thiếu chữ ký ví.");
      const siwe = new SiweMessage(message);
      const expires = nonces.get(siwe.nonce);
      // Consume before asynchronous verification: the same challenge cannot race/replay.
      nonces.delete(siwe.nonce);
      if (!expires || expires < Date.now()) throw new Error("Phiên ký đã hết hạn. Hãy kết nối lại.");
      const origin = new URL(process.env.CLIENT_URL || "http://127.0.0.1:3000");
      if (siwe.uri !== origin.origin || siwe.chainId !== Number(process.env.CHAIN_ID || 31337)) throw new Error("Sai nguồn hoặc mạng ký.");
      const result = await siwe.verify({ signature, nonce: siwe.nonce, domain: origin.host });
      if (!result.success) throw new Error("Chữ ký không hợp lệ.");
      const walletAddress = result.data.address.toLowerCase();
      const user = await prisma.user.upsert({ where: { walletAddress }, update: {}, create: { walletAddress, username: `Artist_${walletAddress.slice(2, 8)}` } });
      const token = jwt.sign({ userId: user.id, walletAddress }, jwtSecret, { expiresIn: "2h" });
      res.json({ success: true, token, user });
    } catch (error) { res.status(401).json({ error: error instanceof Error ? error.message : "Không xác thực được ví." }); }
  }
}
