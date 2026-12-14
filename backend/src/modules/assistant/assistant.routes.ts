import { Router } from "express";
import rateLimit from "express-rate-limit";
import { groqConfigured, groqReply } from "./groq";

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

router.post("/chat", assistantLimiter, async (req, res) => {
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

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    if (!botUrl || !secret) throw new Error("Local AI not configured");
    const response = await fetch(`${botUrl}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-AI-Bot-Secret": secret,
      },
      body: JSON.stringify({ message }),
      signal: controller.signal,
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok || !isAssistantReply(data)) {
      throw new Error("AI service returned an invalid response");
    }
    res.json({ answer: data.answer, citations: Array.isArray(data.citations) ? data.citations : [], provider: "local" });
  } catch (_error) {
    if (groqConfigured()) {
      try {
        const reply = await groqReply(message);
        res.json({ ...reply, provider: "groq" });
        return;
      } catch (error) { console.error("Groq fallback failed:", error); }
    }
    res.status(503).json({ error: "Trợ lý AI đang bận hoặc chưa sẵn sàng. Marketplace vẫn hoạt động bình thường." });
  } finally {
    clearTimeout(timeout);
  }
});

export default router;
