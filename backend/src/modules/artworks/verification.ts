import crypto from "crypto";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import sharp from "sharp";
import { prisma } from "../../config/prisma";
import { ContentModerationStatus, VerificationResult, VerificationStatus } from "@prisma/client";
import { moderateContent } from "./contentModeration";

export const ALGORITHM_VERSION = "imagehash-phash-8-exif-v1";
export const DECLARATION_TEXT = "Tôi xác nhận có quyền hợp pháp để đăng hoặc phát hành NFT cho tác phẩm này.";
const high = Number(process.env.VERIFICATION_HIGH_DISTANCE || 5);
const warning = Number(process.env.VERIFICATION_WARNING_DISTANCE || 12);
const maxPixels = Number(process.env.VERIFICATION_MAX_PIXELS || 40_000_000);
const ttl = 24 * 60 * 60 * 1000;
if (!Number.isInteger(high) || !Number.isInteger(warning) || high < 0 || warning < high || warning > 64) throw new Error("Ngưỡng kiểm tra ảnh không hợp lệ.");

export async function fingerprint(filePath: string) {
  const bytes = await fs.promises.readFile(filePath);
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  const metadata = await sharp(bytes, { limitInputPixels: maxPixels }).metadata();
  if ((metadata.pages || 1) > 1) throw new Error("Ảnh không hợp lệ: hiện chỉ nhận ảnh tĩnh để kiểm tra đầy đủ nội dung.");
  const signatures: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
  if (!metadata.format || !signatures[metadata.format] || !metadata.width || !metadata.height || metadata.width * metadata.height > maxPixels) throw new Error("Ảnh không hợp lệ hoặc vượt giới hạn pixel.");
  const magic = metadata.format === "jpeg" ? bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) : metadata.format === "png" ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : metadata.format === "gif" ? bytes.toString("ascii",0,3) === "GIF" : bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP";
  if (!magic) throw new Error("Chữ ký file ảnh không hợp lệ.");
  const pHash = await new Promise<string>((resolve, reject) => {
    const localPython = path.resolve(__dirname, "../../../.venv-verification", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
    const python = spawn(process.env.VERIFICATION_PYTHON || (fs.existsSync(localPython) ? localPython : "python"), [path.join(__dirname, "phash.py"), filePath], { windowsHide: true });
    let output = "";
    const timer = setTimeout(() => python.kill(), 15000);
    python.stdout.on("data", chunk => output += chunk.toString());
    python.on("error", error => { clearTimeout(timer); reject(error); });
    python.on("close", code => { clearTimeout(timer); const hash = output.trim(); code === 0 && /^[a-f0-9]{16}$/.test(hash) ? resolve(hash) : reject(new Error("Không tính được pHash.")); });
  });
  return { sha256, pHash, algorithmVersion: ALGORITHM_VERSION, mimeType: signatures[metadata.format] };
}

export function distance(a: string, b: string) {
  let bits = BigInt(`0x${a}`) ^ BigInt(`0x${b}`), count = 0;
  while (bits) { count += Number(bits & 1n); bits >>= 1n; }
  return count;
}
export function isPotentialMatch(a: string, b: string) { return distance(a, b) <= warning; }

export function isMintEligible(verification: { verificationStatus: VerificationStatus; contentModerationStatus: ContentModerationStatus; sha256: string; moderationSha256: string | null; moderationReviewedAt: Date | null; moderationCheckedAt: Date | null }) {
  if (!verification.moderationCheckedAt || verification.moderationSha256 !== verification.sha256) return false;
  if (verification.contentModerationStatus === ContentModerationStatus.PASSED) return verification.verificationStatus === VerificationStatus.PASSED || verification.verificationStatus === VerificationStatus.APPROVED;
  if (verification.contentModerationStatus === ContentModerationStatus.FLAGGED || verification.contentModerationStatus === ContentModerationStatus.BLOCKED) return verification.verificationStatus === VerificationStatus.APPROVED && Boolean(verification.moderationReviewedAt);
  return false;
}

export async function verifyUpload(filePath: string, userId: string, originalName: string) {
  const fp = await fingerprint(filePath);
  const existing = await prisma.artworkFingerprint.findMany({ where: { algorithmVersion: ALGORITHM_VERSION }, select: { artworkId: true, sha256: true, pHash: true } });
  const ranked = existing.map(item => ({ ...item, hammingDistance: distance(fp.pHash, item.pHash), exact: item.sha256 === fp.sha256 })).filter(item => item.exact || item.hammingDistance <= warning).sort((a,b) => Number(b.exact) - Number(a.exact) || a.hammingDistance - b.hammingDistance).slice(0,5);
  const result = ranked.some(item => item.exact) ? VerificationResult.EXACT_DUPLICATE : ranked.some(item => item.hammingDistance <= high) ? VerificationResult.HIGH_SIMILARITY : ranked.length ? VerificationResult.POTENTIAL_DUPLICATE : VerificationResult.PASSED;
  const moderation = await moderateContent(await fs.promises.readFile(filePath));
  const verificationStatus = moderation.status === ContentModerationStatus.FAILED ? VerificationStatus.FAILED : result === VerificationResult.PASSED && moderation.status === ContentModerationStatus.PASSED ? VerificationStatus.PASSED : VerificationStatus.REVIEW_REQUIRED;
  const verification = await prisma.artworkVerification.create({ data: {
    userId, sha256: fp.sha256, pHash: fp.pHash, algorithmVersion: ALGORITHM_VERSION, verificationStatus, verificationResult: result,
    contentModerationStatus: moderation.status, drawingScore: moderation.scores?.Drawing, neutralScore: moderation.scores?.Neutral,
    sexyScore: moderation.scores?.Sexy, hentaiScore: moderation.scores?.Hentai, pornScore: moderation.scores?.Porn,
    explicitScore: moderation.explicitScore, moderationModelName: moderation.modelName, moderationModelVersion: moderation.modelVersion,
    moderationPolicyVersion: moderation.policyVersion, moderationSha256: fp.sha256, moderationReason: moderation.reason,
    moderationCheckedAt: moderation.checkedAt, tempPath: filePath, originalName, expiresAt: new Date(Date.now() + ttl),
    matches: { create: ranked.map(item => ({ matchedArtworkId: item.artworkId, matchType: item.exact ? VerificationResult.EXACT_DUPLICATE : item.hammingDistance <= high ? VerificationResult.HIGH_SIMILARITY : VerificationResult.POTENTIAL_DUPLICATE, hammingDistance: item.hammingDistance, similarity: (1 - item.hammingDistance / 64) * 100 })) }
  }, include: { matches: true } });
  return verification;
}

export async function publicVerification(verification: { id: string; verificationStatus: VerificationStatus; verificationResult: VerificationResult; checkedAt: Date; expiresAt: Date; sha256: string; pHash: string; contentModerationStatus: ContentModerationStatus; moderationReason: string | null; moderationCheckedAt: Date | null; moderationModelName: string | null; moderationPolicyVersion: string | null; matches: { matchedArtworkId: string; similarity: number; matchType: VerificationResult }[] }) {
  const ids = verification.matches.map(item => item.matchedArtworkId);
  const artworks = await prisma.artwork.findMany({ where: { id: { in: ids }, archivedAt: null, OR: [{ tokenId: { not: null } }, { status: "DRAFT", tokenId: null }] }, select: { id: true, title: true, thumbnailUrl: true, tokenId: true, artist: { select: { username: true } } } });
  return { id: verification.id, status: verification.verificationStatus, result: verification.verificationResult, checkedAt: verification.checkedAt, expiresAt: verification.expiresAt, sha256: verification.sha256, pHash: verification.pHash,
    moderation: { status: verification.contentModerationStatus, reason: verification.moderationReason, checkedAt: verification.moderationCheckedAt, modelName: verification.moderationModelName, policyVersion: verification.moderationPolicyVersion },
    matches: verification.matches.flatMap(item => { const artwork = artworks.find(a => a.id === item.matchedArtworkId); return artwork ? [{ artwork, similarity: item.similarity, matchType: item.matchType }] : []; }) };
}

export async function cleanExpiredUploads() {
  const expired = await prisma.artworkVerification.findMany({ where: { expiresAt: { lt: new Date() }, tempPath: { not: null } }, select: { id: true, tempPath: true } });
  for (const item of expired) { if (item.tempPath) await fs.promises.unlink(item.tempPath).catch(() => undefined); await prisma.artworkVerification.update({ where: { id: item.id }, data: { tempPath: null } }); }
}
