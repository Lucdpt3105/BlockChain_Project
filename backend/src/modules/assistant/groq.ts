import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

type Citation = { source: string; heading: string };
type Section = Citation & { text: string; terms: Set<string> };

const sensitive = /\b(seed\s*phrase|recovery\s*phrase|mnemonic|private\s*key|password|mật\s*khẩu|kh[oó]a\s*ri[eê]ng|c[uụ]m\s*t[uừ]\s*kh[oô]i\s*ph[uụ]c)\b/i;
const words = (text: string) => new Set((text.toLocaleLowerCase("vi").match(/[\p{L}\p{N}]{3,}/gu) || []).filter((word) => !["trong", "được", "những", "của", "cho", "với", "mình", "không", "thế", "nào"].includes(word)));

function sections(): Section[] {
  const dir = resolve(__dirname, "../../../knowledge");
  return readdirSync(dir).filter((file) => file.endsWith(".md")).flatMap((source) => {
    const markdown = readFileSync(resolve(dir, source), "utf8");
    return markdown.split(/(?=^## )/m).map((text) => {
      const heading = /^## (.+)/m.exec(text)?.[1] || /^# (.+)/m.exec(text)?.[1] || source;
      return { source, heading, text, terms: words(`${heading} ${heading} ${text}`) };
    });
  });
}

let cachedSections: Section[] | undefined;

export function groqConfigured(): boolean {
  return !!process.env.GROQ_API_KEY?.trim();
}

export async function groqReply(message: string): Promise<{ answer: string; citations: Citation[] }> {
  if (sensitive.test(message)) return { answer: "Vì an toàn, bạn không nên gửi seed phrase, private key hoặc mật khẩu cho bất kỳ ai, kể cả chatbot.", citations: [] };
  const questionTerms = words(message);
  const ranked = (cachedSections ||= sections()).map((section) => ({ section, score: [...questionTerms].filter((term) => section.terms.has(term)).length }))
    .filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 4);
  if (!ranked.length) return { answer: "Tôi không tìm thấy thông tin này trong tài liệu của dự án.", citations: [] };
  const context = ranked.map(({ section }) => `[Nguồn: ${section.source} | ${section.heading}]\n${section.text}`).join("\n\n---\n\n").slice(0, 12000);
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
      messages: [
        { role: "system", content: "Bạn là trợ lý Krypt ArtMarket. Trả lời ngắn gọn bằng tiếng Việt, chỉ dựa vào tài liệu được cung cấp. Nếu tài liệu không đủ, nói: Tôi không tìm thấy thông tin này trong tài liệu của dự án. Không suy đoán, không đưa lời khuyên đầu tư hoặc yêu cầu thông tin ví bí mật. Nhắc người dùng tự kiểm tra thao tác trong MetaMask." },
        { role: "user", content: `Tài liệu:\n${context}\n\nCâu hỏi: ${message}` },
      ],
      temperature: 0.2,
      max_completion_tokens: 350,
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Groq returned ${response.status}`);
  const data: any = await response.json();
  const answer = data?.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim()) throw new Error("Groq returned no answer");
  return { answer: answer.trim(), citations: ranked.map(({ section }) => ({ source: section.source, heading: section.heading })) };
}
