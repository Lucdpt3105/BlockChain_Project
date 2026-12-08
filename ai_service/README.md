# Krypt ArtMarket — Local RAG service

Service này chạy **hoàn toàn local**: embedding, FAISS, retrieval và LLM đều ở máy/VPS của dự án. Browser không gọi thẳng service này; chỉ `backend/` được phép gọi qua shared secret.

## Chuẩn bị một lần

Từ `ai_service/` trên PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env

node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Đặt cùng giá trị ngẫu nhiên dài cho `AI_BOT_SHARED_SECRET` trong `ai_service/.env` và `backend/.env`. Sau đó tạo index từ Markdown trong `knowledge/`:

```powershell
python -m app.ingest --check
python -m app.ingest
```

Lệnh ingest chỉ tải model embedding `intfloat/multilingual-e5-small` về cache local ở lần đầu. Các file index sinh ra trong `data/` không được commit.

## Chạy model local

Tải một bản GGUF `Qwen2.5-1.5B-Instruct` quantization `Q4_K_M` vào `models/` (không commit model), rồi dùng binary `llama-server` của llama.cpp:

```powershell
llama-server -m .\models\Qwen2.5-1.5B-Instruct-Q4_K_M.gguf --host 127.0.0.1 --port 8080 -c 2048
```

Chỉ bind `127.0.0.1`; không public port 8080. Cuối cùng, ở terminal khác:

```powershell
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Kiểm tra `http://127.0.0.1:8000/health`. API `/chat` yêu cầu header `X-AI-Bot-Secret`, nên test bình thường thông qua web/backend thay vì gọi nó từ browser.

## Quy tắc trả lời

- Chỉ dựa vào chunk tìm được từ `knowledge/`, kèm file/heading citation.
- Từ chối seed phrase, private key và mật khẩu.
- Không tư vấn đầu tư hoặc dự đoán giá ETH.
- Nếu model/index lỗi, backend trả fallback để marketplace vẫn hoạt động.

## Deploy sau này

Trên VPS, giữ `llama-server` và FastAPI ở loopback, để reverse proxy chỉ public Express/React. Docker hoá hai process này hoặc dùng systemd; không thay đổi giao thức giữa client, backend và AI service.
