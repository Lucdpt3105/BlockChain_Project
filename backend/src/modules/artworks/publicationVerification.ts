import { Prisma } from "@prisma/client";
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { prisma } from "../../config/prisma";
import { fingerprint, isMintEligible, isPotentialMatch, verifyUpload } from "./verification";

export class VerificationError extends Error {
  constructor(message: string, public status = 403) { super(message); }
}

export async function checkPublication(filePath: string, userId: string, originalName: string, verificationId?: string) {
  let retainedPath = filePath;
  if (!verificationId) {
    retainedPath = path.join(path.dirname(filePath), randomUUID());
    await fs.promises.copyFile(filePath, retainedPath);
  }
  const verification = verificationId
    ? await prisma.artworkVerification.findFirst({ where: { id: verificationId, userId } })
    : await verifyUpload(retainedPath, userId, originalName).catch(async error => { await fs.promises.unlink(retainedPath).catch(() => undefined); throw error; });
  if (!verification) throw new VerificationError("Không tìm thấy hồ sơ kiểm tra của bạn.");
  if (!isMintEligible(verification)) throw new VerificationError(
    verification.contentModerationStatus === "FAILED" ? "Dịch vụ kiểm duyệt chưa sẵn sàng. Hãy thử lại; ảnh chưa được đăng."
      : "Ảnh trùng/tương đồng hoặc có nội dung nhạy cảm. Hãy kiểm tra ảnh và gửi yêu cầu xem xét trước khi đăng.",
    verification.contentModerationStatus === "FAILED" ? 503 : 403);
  if (verification.expiresAt <= new Date()) throw new VerificationError("Kết quả kiểm tra đã hết hạn. Hãy kiểm tra lại ảnh.");
  const fresh = await fingerprint(filePath);
  if (fresh.sha256 !== verification.sha256 || fresh.pHash !== verification.pHash || fresh.algorithmVersion !== verification.algorithmVersion) throw new VerificationError("Ảnh đã thay đổi sau khi kiểm tra. Hãy kiểm tra lại ảnh.", 409);
  return verification;
}

export async function createVerifiedArtwork(verificationId: string, data: Prisma.ArtworkUncheckedCreateInput) {
  return prisma.$transaction(async tx => {
    // Serialize publication decisions so simultaneous uploads cannot both pass
    // the last duplicate check before their fingerprints are recorded.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(73910241)`;
    const verification = await tx.artworkVerification.findUnique({ where: { id: verificationId } });
    if (!verification || verification.userId !== data.artistId || verification.artworkId || verification.expiresAt <= new Date() || !isMintEligible(verification)) throw new VerificationError("Hồ sơ đã được sử dụng, hết hạn hoặc chưa được duyệt.", 409);
    if (data.collectionId && !await tx.collection.findFirst({ where: { id: data.collectionId, ownerId: data.artistId }, select: { id: true } })) throw new VerificationError("Bộ sưu tập không còn tồn tại hoặc không thuộc tác giả.", 409);
    if (verification.verificationStatus !== "APPROVED") {
      const known = await tx.artworkFingerprint.findMany({ where: { algorithmVersion: verification.algorithmVersion }, select: { sha256: true, pHash: true } });
      if (known.some(item => item.sha256 === verification.sha256 || isPotentialMatch(item.pHash, verification.pHash))) throw new VerificationError("Tác phẩm trùng hoặc tương đồng đã được đăng. Hãy kiểm tra lại ảnh.", 409);
    }
    const artwork = await tx.artwork.create({ data, include: { artist: { select: { id: true, walletAddress: true, username: true, avatarUrl: true } } } });
    await tx.artworkFingerprint.create({ data: { artworkId: artwork.id, sha256: verification.sha256, pHash: verification.pHash, algorithmVersion: verification.algorithmVersion } });
    await tx.artworkVerification.update({ where: { id: verification.id }, data: { artworkId: artwork.id } });
    return artwork;
  });
}
