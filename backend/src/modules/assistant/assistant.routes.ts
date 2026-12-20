import { Router } from "express";
import rateLimit from "express-rate-limit";
import { groqConfigured, groqReply } from "./groq";
import { authMiddleware, AuthenticatedRequest } from "../../common/middlewares/auth.middleware";
import { assistantQuota, reserveAssistantRequest, refundAssistantRequest } from "./quota";

const router = Router();

type AssistantReply = {
  answer: string;
  citations?: unknown;
};

function isAssistantReply(value: unknown): value is AssistantReply {
  return typeof value === "object" && value !== null && typeof (value as { answer?: unknown }).answer === "string";
}

const assistantLimiter = rateLimit({
  windowMs: 60_000,
  limit: 12,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Bạn đã gửi quá nhiều câu hỏi. Vui lòng thử lại sau một phút." },
});

router.get("/status", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (groqConfigured()) {
    res.json({ available: true, provider: "groq" });
    return;
  }
  const botUrl = process.env.AI_BOT_URL?.replace(/\/$/, "");
  if (!botUrl || !process.env.AI_BOT_SHARED_SECRET) {
    res.json({ available: groqConfigured(), provider: groqConfigured() ? "groq" : "none" });
    return;
  }
  try {
    const response = await fetch(`${botUrl}/health`, { signal: AbortSignal.timeout(2500) });
    const health: unknown = await response.json();
    const localReady = response.ok && typeof health === "object" && health !== null && (health as { status?: unknown }).status === "ok";
    res.json({ available: localReady || groqConfigured(), provider: localReady ? "local" : groqConfigured() ? "groq" : "none" });
  } catch {
    res.json({ available: groqConfigured(), provider: groqConfigured() ? "groq" : "none" });
  }
});

router.get("/quota", authMiddleware, async (req: AuthenticatedRequest, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  try { res.json(await assistantQuota(req.user!.userId)); }
  catch (error) { next(error); }
});

router.post("/chat", authMiddleware, assistantLimiter, async (req: AuthenticatedRequest, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > 1200) {
    res.status(400).json({ error: "Câu hỏi phải có từ 1 đến 1200 ký tự." });
    return;
  }

  const botUrl = process.env.AI_BOT_URL?.replace(/\/$/, "");
  const secret = process.env.AI_BOT_SHARED_SECRET;
  if ((!botUrl || !secret) && !groqConfigured()) {
    res.status(503).json({ error: "Trợ lý AI đang chưa được cấu hình. Hãy xem phần hướng dẫn của sàn." });
    return;
  }

  let requestId: string | null = null;
  try {
    const reservation = await reserveAssistantRequest(req.user!.userId);
    requestId = reservation.requestId;
    if (!requestId) {
      const retryAfter = Math.max(1, Math.ceil((Date.parse(reservation.quota.resetsAt!) - Date.now()) / 1000));
      res.setHeader("Retry-After", retryAfter);
      res.status(429).json({ error: "Bạn đã dùng hết 3 lượt chat trong 24 giờ. Vui lòng chờ lượt tiếp theo.", quota: reservation.quota });
      return;
    }
    if (groqConfigured()) {
      const reply = await groqReply(message);
      res.json({ ...reply, provider: "groq", quota: await assistantQuota(req.user!.userId) });
      return;
    }
    const response = await fetch(`${botUrl}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-AI-Bot-Secret": secret! },
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(60_000),
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok || !isAssistantReply(data) || !data.answer.trim()) throw new Error("AI service returned an invalid response");
    res.json({ answer: data.answer, citations: [], provider: "local", quota: await assistantQuota(req.user!.userId) });
  } catch (error) {
    console.error("Assistant request failed:", error);
    if (requestId) {
      try { await refundAssistantRequest(requestId); }
      catch (refundError) { next(refundError); return; }
    }
    res.status(503).json({ error: "Trợ lý AI đang bận hoặc chưa sẵn sàng. Vui lòng thử lại sau; lượt chat chưa bị trừ." });
  }
});

export default router;
