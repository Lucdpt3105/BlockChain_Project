from __future__ import annotations

import hmac
import re
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Header, HTTPException, status
from pydantic import BaseModel, Field

from app.rag import LocalRetriever, format_context
from app.settings import get_settings


settings = get_settings()
retriever = LocalRetriever(settings)

SYSTEM_PROMPT = """Bạn là trợ lý nội bộ của Krypt ArtMarket. Trả lời bằng tiếng Việt,
ngắn gọn và chỉ dựa trên ngữ cảnh được cung cấp. Nếu ngữ cảnh không đủ, hãy nói rõ
\"Tôi không tìm thấy thông tin này trong tài liệu của dự án\"; không suy đoán. Không đưa
lời khuyên đầu tư, không dự đoán/bịa giá ETH, không yêu cầu hoặc xử lý seed phrase,
private key hay mật khẩu. Khi hướng dẫn thao tác, nhắc người dùng tự kiểm tra kỹ trong MetaMask."""

SENSITIVE_PATTERN = re.compile(
    r"\b(seed\s*phrase|recovery\s*phrase|mnemonic|private\s*key|password|mật\s*khẩu|kh[oó]a\s*ri[eê]ng|c[uụ]m\s*t[uừ]\s*kh[oô]i\s*ph[uụ]c)\b",
    re.IGNORECASE,
)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1200)


class Citation(BaseModel):
    source: str
    heading: str


class ChatResponse(BaseModel):
    answer: str
    citations: list[Citation]


def _require_backend_secret(value: str | None) -> None:
    if not settings.shared_secret:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "AI service has no shared secret configured.")
    if not value or not hmac.compare_digest(value, settings.shared_secret):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Unauthorized AI service request.")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield


app = FastAPI(title="Krypt ArtMarket Local RAG", version="1.0.0", lifespan=lifespan)


@app.get("/health")
async def health() -> dict[str, object]:
    index_ready = retriever.ready()
    model_ready = False
    if index_ready:
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(2.0)) as client:
                response = await client.get(f"{settings.llama_server_url}/health")
                model_ready = response.is_success and response.json().get("status") == "ok"
        except (httpx.HTTPError, ValueError):
            pass
    return {
        "status": "ok" if index_ready and model_ready else ("index_missing" if not index_ready else "model_unavailable"),
        "rag_index_ready": index_ready,
        "model_ready": model_ready,
        "model": settings.llama_model_name,
    }


@app.post("/chat", response_model=ChatResponse)
async def chat(
    payload: ChatRequest,
    x_ai_bot_secret: str | None = Header(default=None),
) -> ChatResponse:
    _require_backend_secret(x_ai_bot_secret)
    question = payload.message.strip()
    if SENSITIVE_PATTERN.search(question):
        return ChatResponse(
            answer="Vì an toàn, bạn không nên gửi seed phrase, private key hoặc mật khẩu cho bất kỳ ai, kể cả chatbot. Hãy giữ chúng chỉ trong ví MetaMask của bạn.",
            citations=[],
        )
    if not retriever.ready():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "RAG index is not ready. Run the ingest step first.")

    try:
        results = retriever.search(question)
        if not results:
            return ChatResponse(answer="Tôi không tìm thấy thông tin này trong tài liệu của dự án.", citations=[])
        context = format_context(results, settings.max_context_chars)
        prompt = f"Ngữ cảnh tài liệu:\n{context}\n\nCâu hỏi người dùng: {question}"
        async with httpx.AsyncClient(timeout=httpx.Timeout(55.0, connect=4.0)) as client:
            response = await client.post(
                f"{settings.llama_server_url}/v1/chat/completions",
                json={
                    "model": settings.llama_model_name,
                    "messages": [
                        {"role": "system", "content": SYSTEM_PROMPT},
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.2,
                    "top_p": 0.9,
                    "max_tokens": 350,
                },
            )
            response.raise_for_status()
            answer = response.json()["choices"][0]["message"]["content"]
            if not isinstance(answer, str) or not answer.strip():
                raise KeyError("Model response did not contain text")
            answer = answer.strip()
    except (httpx.HTTPError, KeyError, RuntimeError) as error:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Local language model is temporarily unavailable.") from error

    citations = []
    seen: set[tuple[str, str]] = set()
    for result in results:
        key = (result.chunk.source, result.chunk.heading)
        if key not in seen:
            citations.append(Citation(source=key[0], heading=key[1]))
            seen.add(key)
    return ChatResponse(answer=answer, citations=citations)
