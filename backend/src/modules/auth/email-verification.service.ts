import { randomBytes } from "crypto";
import { prisma } from "../../config/prisma";
import { tokenHash } from "./auth.service";

export type VerificationIdentity = { firebaseUid?: string; identityUid?: string; walletAddress?: string };

export async function prepareEmailVerification(email: string, identity: VerificationIdentity = {}, username?: string) {
  const user = await prisma.user.upsert({
    where: { email }, update: {},
    create: { email, username: username || "Thành viên KRYPT" },
  });
  if (user.accountStatus !== "ACTIVE") throw new Error("ACCOUNT_DISABLED");
  await prisma.authToken.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });
  const ticket = randomBytes(32).toString("base64url");
  await prisma.authToken.create({ data: {
    userId: user.id, tokenHash: tokenHash(ticket),
    purpose: JSON.stringify({ type: "VERIFY_IDENTITY", email, ...identity }),
    expiresAt: new Date(Date.now() + 30 * 60_000),
  } });
  return { success: false, requiresEmailVerification: true, email, ticket, error: "Hãy mở liên kết xác thực trong email trước khi đăng nhập." };
}
