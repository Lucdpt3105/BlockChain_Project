import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { User } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { jwtSecret } from "../../config/security";

export const tokenHash = (value: string) => createHash("sha256").update(value).digest("hex");
export const publicUser = (user: User) => {
  const { passwordHash: _passwordHash, ...safe } = user;
  return { ...safe, hasPassword: Boolean(user.firebaseEmailEnabled || user.passwordHash), legacyEmail: Boolean(user.passwordHash && !user.firebaseUid) };
};
export const checkPassword = (password: string, hash: string) => bcrypt.compare(password, hash);
export const accessTokenFor = (user: User) => jwt.sign(
  { userId: user.id, walletAddress: user.walletAddress, role: user.role, authVersion: user.authVersion },
  jwtSecret,
  { expiresIn: "15m" }
);

export async function issueSession(user: User) {
  const refreshToken = randomBytes(48).toString("base64url");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await prisma.$transaction([
    prisma.refreshToken.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } }),
    prisma.refreshToken.create({ data: { tokenHash: tokenHash(refreshToken), userId: user.id, expiresAt } }),
  ]);
  return { success: true, token: accessTokenFor(user), refreshToken, user: publicUser(user) };
}

export async function issueOneTimeToken(userId: string, purpose: "VERIFY_EMAIL" | "RESET_PASSWORD", minutes: number) {
  const rawToken = randomBytes(32).toString("base64url");
  await prisma.$transaction([
    prisma.authToken.deleteMany({ where: { userId, purpose } }),
    prisma.authToken.create({ data: { userId, purpose, tokenHash: tokenHash(rawToken), expiresAt: new Date(Date.now() + minutes * 60_000) } }),
  ]);
  return rawToken;
}

export async function consumeOneTimeToken(rawToken: string, purpose: "VERIFY_EMAIL" | "RESET_PASSWORD") {
  if (!/^[\w-]{40,100}$/.test(rawToken)) return null;
  const row = await prisma.authToken.findUnique({ where: { tokenHash: tokenHash(rawToken) } });
  if (!row || row.purpose !== purpose || row.usedAt || row.expiresAt <= new Date()) return null;
  const claim = await prisma.authToken.updateMany({ where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
  return claim.count === 1 ? row : null;
}
