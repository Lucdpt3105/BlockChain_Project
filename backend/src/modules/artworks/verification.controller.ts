import { Response } from "express";
import fs from "fs";
import path from "path";
import { AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { prisma } from "../../config/prisma";
import { DECLARATION_TEXT, publicVerification, verifyUpload } from "./verification";
import { VerificationStatus } from "@prisma/client";

const own = async (id: string, userId: string) => prisma.artworkVerification.findFirst({ where: { id, userId }, include: { matches: true, evidence: { select: { id: true, evidenceType: true, description: true, createdAt: true } } } });
const safe = (error: unknown) => error instanceof Error && /Ảnh không hợp lệ|Chữ ký file/.test(error.message) ? error.message : "Chưa thể kiểm tra tác phẩm. Vui lòng thử lại.";

export class VerificationController {
  static async check(req: AuthenticatedRequest, res: Response) {
    if (!req.file || !req.user) { res.status(400).json({ error: "Vui lòng tải ảnh lên." }); return; }
    try {
      const result = await verifyUpload(req.file.path, req.user.userId, req.file.originalname);
      res.status(201).json({ verification: await publicVerification(result) });
    } catch (error) { await fs.promises.unlink(req.file.path).catch(() => undefined); res.status(422).json({ error: safe(error) }); }
  }

  static async get(req: AuthenticatedRequest, res: Response) {
    const item = await own(req.params.id, req.user!.userId);
    if (!item) { res.status(404).json({ error: "Không tìm thấy hồ sơ xác minh." }); return; }
    const artwork = item.artworkId ? await prisma.artwork.findUnique({ where: { id: item.artworkId }, select: { thumbnailUrl: true } }) : null;
    res.json({ verification: { ...await publicVerification(item), thumbnailUrl: artwork?.thumbnailUrl || null, hasPrivatePreview: Boolean(item.tempPath), evidence: item.evidence, reviewReason: item.reviewReason } });
  }

  static async preview(req: AuthenticatedRequest, res: Response) {
    const item = req.user!.role === "ADMIN" ? await prisma.artworkVerification.findUnique({ where: { id: req.params.id } }) : await own(req.params.id, req.user!.userId);
    if (!item?.tempPath) { res.status(404).json({ error: "Ảnh xem trước đã hết hạn." }); return; }
    const header = Buffer.alloc(12);
    try {
      const handle = await fs.promises.open(item.tempPath, "r");
      try { await handle.read(header, 0, 12, 0); } finally { await handle.close(); }
      const type = header.subarray(0,3).equals(Buffer.from([255,216,255])) ? "image/jpeg" : header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? "image/png" : header.toString("ascii",0,3) === "GIF" ? "image/gif" : header.toString("ascii",0,4) === "RIFF" && header.toString("ascii",8,12) === "WEBP" ? "image/webp" : null;
      if (!type) throw new Error("invalid");
      res.type(type).sendFile(item.tempPath);
    } catch { res.status(404).json({ error: "Ảnh xem trước không còn sẵn sàng." }); }
  }

  static async mine(req: AuthenticatedRequest, res: Response) {
    const items = await prisma.artworkVerification.findMany({ where: { userId: req.user!.userId }, orderBy: { createdAt: "desc" }, select: { id: true, artworkId: true, verificationStatus: true, verificationResult: true, contentModerationStatus: true, checkedAt: true, expiresAt: true, originalName: true, tempPath: true } });
    res.json({ verifications: items.map(({ tempPath, ...item }) => ({ ...item, hasPrivatePreview: Boolean(tempPath) })) });
  }
  static async deleteDraft(req: AuthenticatedRequest, res: Response) {
    try {
      const item = await prisma.artworkVerification.findFirst({ where: { id: req.params.id, userId: req.user!.userId, artworkId: null }, select: { id: true, tempPath: true, evidence: { select: { storageKey: true } } } });
      if (!item) { res.status(404).json({ error: "Không tìm thấy hồ sơ kiểm tra chưa phát hành của bạn." }); return; }
      const deleted = await prisma.artworkVerification.deleteMany({ where: { id: item.id, userId: req.user!.userId, artworkId: null } });
      if (deleted.count !== 1) { res.status(409).json({ error: "Hồ sơ đã thay đổi. Hãy tải lại trang." }); return; }
      for (const file of [item.tempPath, ...item.evidence.map(evidence => evidence.storageKey)]) if (file) await fs.promises.unlink(file).catch(() => undefined);
      res.json({ success: true });
    } catch { res.status(409).json({ error: "Không thể xóa hồ sơ kiểm tra lúc này." }); }
  }

  static async evidence(req: AuthenticatedRequest, res: Response) {
    const item = await own(req.params.id, req.user!.userId);
    if (!item || !req.file) { if (req.file) await fs.promises.unlink(req.file.path).catch(() => undefined); res.status(404).json({ error: "Không tìm thấy hồ sơ hoặc tài liệu." }); return; }
    const allowed = ["SOURCE_FILE", "CREATION_PROCESS", "LICENSE", "OTHER"];
    if (!allowed.includes(req.body.evidenceType)) { await fs.promises.unlink(req.file.path).catch(() => undefined); res.status(400).json({ error: "Loại bằng chứng không hợp lệ." }); return; }
    const header = Buffer.alloc(12);
    const handle = await fs.promises.open(req.file.path, "r");
    try { await handle.read(header, 0, 12, 0); } finally { await handle.close(); }
    const mime = req.file.mimetype;
    const valid = mime === "application/pdf" ? header.toString("ascii", 0, 5) === "%PDF-" : mime === "image/png" ? header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : mime === "image/jpeg" ? header.subarray(0,3).equals(Buffer.from([255,216,255])) : mime === "image/webp" ? header.toString("ascii",0,4) === "RIFF" && header.toString("ascii",8,12) === "WEBP" : false;
    if (!valid) { await fs.promises.unlink(req.file.path).catch(() => undefined); res.status(422).json({ error: "Chữ ký file bằng chứng không hợp lệ." }); return; }
    const folder = path.resolve(process.cwd(), "private-uploads", "evidence");
    await fs.promises.mkdir(folder, { recursive: true });
    const storageKey = path.join(folder, path.basename(req.file.path));
    await fs.promises.rename(req.file.path, storageKey);
    await prisma.authorshipEvidence.create({ data: { verificationId: item.id, userId: req.user!.userId, evidenceType: req.body.evidenceType, storageKey, description: String(req.body.description || "").slice(0,500) } });
    res.status(201).json({ success: true });
  }

  static async requestReview(req: AuthenticatedRequest, res: Response) {
    const item = await own(req.params.id, req.user!.userId);
    if (!item || item.verificationStatus !== VerificationStatus.REVIEW_REQUIRED) { res.status(400).json({ error: "Hồ sơ không cần kiểm duyệt." }); return; }
    if (req.body.declaration !== true) { res.status(400).json({ error: "Cần cam kết quyền sử dụng tác phẩm." }); return; }
    await prisma.artworkVerification.update({ where: { id: item.id }, data: { declarationVersion: "krypt-authorship-v1", declarationText: DECLARATION_TEXT, declaredAt: new Date() } });
    res.json({ success: true, status: "REVIEW_REQUIRED" });
  }

  static async review(req: AuthenticatedRequest, res: Response) {
    const status = req.body.decision === "APPROVED" ? VerificationStatus.APPROVED : req.body.decision === "REJECTED" ? VerificationStatus.REJECTED : null;
    const reason = typeof req.body.reason === "string" ? req.body.reason.trim().slice(0,1000) : "";
    if (!status || !reason) { res.status(400).json({ error: "Cần quyết định và lý do kiểm duyệt." }); return; }
    const item = await prisma.artworkVerification.findUnique({ where: { id: req.params.id } });
    if (!item || item.verificationStatus !== VerificationStatus.REVIEW_REQUIRED || !item.declaredAt) { res.status(400).json({ error: "Hồ sơ chưa sẵn sàng kiểm duyệt." }); return; }
    if (item.moderationSha256 !== item.sha256 || !["PASSED", "FLAGGED", "BLOCKED"].includes(item.contentModerationStatus)) { res.status(400).json({ error: "Ảnh chưa được AI kiểm duyệt thành công. Vui lòng kiểm tra lại ảnh." }); return; }
    try { await prisma.$transaction(async tx => {
      const now = new Date();
      const claimed = await tx.artworkVerification.updateMany({ where: { id: item.id, verificationStatus: VerificationStatus.REVIEW_REQUIRED, declaredAt: { not: null } }, data: { verificationStatus: status, reviewedById: req.user!.userId, reviewReason: reason, reviewedAt: now, moderationReviewedById: req.user!.userId, moderationReviewedAt: now, moderationReviewNote: reason, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
      if (claimed.count !== 1) throw new Error("Hồ sơ đã được xử lý.");
      await tx.moderationDecision.create({ data: { verificationId: item.id, reviewerId: req.user!.userId, decision: status, reason } });
    });
    res.json({ success: true, status });
    } catch { res.status(409).json({ error: "Hồ sơ đã được xử lý hoặc không thể lưu quyết định." }); }
  }

  static async queue(_req: AuthenticatedRequest, res: Response) {
    const items = await prisma.artworkVerification.findMany({ where: { verificationStatus: VerificationStatus.REVIEW_REQUIRED, declaredAt: { not: null } }, orderBy: { checkedAt: "asc" }, take: 100, select: { id: true, userId: true, artworkId: true, verificationResult: true, contentModerationStatus: true, moderationReason: true, explicitScore: true, drawingScore: true, neutralScore: true, sexyScore: true, hentaiScore: true, pornScore: true, checkedAt: true, declaredAt: true, matches: { select: { matchedArtworkId: true, similarity: true } }, evidence: { select: { id: true, evidenceType: true, description: true, createdAt: true } } } });
    res.json({ verifications: items });
  }

  static async adminDetail(req: AuthenticatedRequest, res: Response) {
    const item = await prisma.artworkVerification.findUnique({ where: { id: req.params.id }, include: { matches: { select: { matchedArtworkId: true, matchType: true, hammingDistance: true, similarity: true } }, evidence: { select: { id: true, evidenceType: true, description: true, createdAt: true } }, moderationDecisions: { orderBy: { createdAt: "desc" }, select: { decision: true, reason: true, createdAt: true, reviewerId: true } } } });
    if (!item) { res.status(404).json({ error: "Không tìm thấy hồ sơ kiểm duyệt." }); return; }
    const { tempPath, ...safe } = item;
    res.json({ verification: { ...safe, hasPrivatePreview: Boolean(tempPath) } });
  }

  static async downloadEvidence(req: AuthenticatedRequest, res: Response) {
    const item = await prisma.authorshipEvidence.findFirst({ where: { id: req.params.evidenceId, verificationId: req.params.id } });
    if (!item || (item.userId !== req.user!.userId && req.user!.role !== "ADMIN")) { res.status(404).json({ error: "Không tìm thấy tài liệu." }); return; }
    res.setHeader("Content-Disposition", "attachment; filename=evidence");
    res.setHeader("Content-Type", "application/octet-stream");
    res.sendFile(item.storageKey);
  }
}
