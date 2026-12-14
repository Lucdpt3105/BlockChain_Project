# Krypt ArtMarket — AI service local

Đây là chatbot RAG chạy local: embedding, FAISS retrieval và LLM đều ở máy/VPS của project. Service không được mở ra browser; chỉ backend Express gọi endpoint `/chat` bằng shared secret.

AI service là tùy chọn. Không chạy nó thì marketplace vẫn dùng được, còn chatbot sẽ trả trạng thái chưa sẵn sàng.

## Phụ thuộc

- Python 3.12
- `llama-server` từ [llama.cpp](https://github.com/ggml-org/llama.cpp)
- Model GGUF phù hợp với llama.cpp, ví dụ `Qwen2.5-1.5B-Instruct-Q4_K_M.gguf`
- Backend marketplace đã được cấu hình theo [README ở thư mục gốc](../README.md)

## Cài đặt và tạo RAG index

Mở PowerShell trong `ai_service/`:

```powershell
Set-Location H:\Programming\BlockChain_Project\ai_service
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Tạo một secret ngẫu nhiên:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Đặt cùng một giá trị cho hai biến sau:

```dotenv
# ai_service/.env
AI_BOT_SHARED_SECRET=<secret-vừa-tạo>

# backend/.env
AI_BOT_URL=http://127.0.0.1:8000
AI_BOT_SHARED_SECRET=<cùng-secret>
```

Không commit `.env` hay public cổng `8000`/`8080`.

Tạo index từ các tài liệu Markdown trong `knowledge/`:

```powershell
python -m app.ingest --check
python -m app.ingest
```

Lần đầu lệnh ingest tải embedding model `intfloat/multilingual-e5-small` vào cache local. Index được tạo ở `data/` và cần chạy lại sau khi thay đổi tài liệu trong `knowledge/`.

## Khởi động service

Đặt file GGUF vào `models/` (thư mục này không commit). Terminal 1 chạy llama.cpp, chỉ bind loopback:

```powershell
Set-Location H:\Programming\BlockChain_Project\ai_service
llama-server -m .\models\Qwen2.5-1.5B-Instruct-Q4_K_M.gguf --host 127.0.0.1 --port 8080 -c 2048
```

Terminal 2 kích hoạt virtual environment và chạy FastAPI:

```powershell
Set-Location H:\Programming\BlockChain_Project\ai_service
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Kiểm tra readiness:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
```

Kết quả cần có `status: "ok"` và `rag_index_ready: true`. Cuối cùng khởi động lại backend bằng `npm run dev:local` để nó nhận `AI_BOT_URL` và `AI_BOT_SHARED_SECRET`.

## Kiến trúc và giới hạn

```text
Browser → Express backend (:4002) → FastAPI RAG (:8000) → llama.cpp (:8080)
                                      └→ FAISS index + knowledge/
```

- `/chat` yêu cầu header `X-AI-Bot-Secret`; không gọi trực tiếp từ browser.
- Câu trả lời chỉ dựa trên chunk truy xuất từ `knowledge/` và kèm citation file/heading.
- Service từ chối seed phrase, private key và mật khẩu; không đưa tư vấn đầu tư hay dự đoán giá ETH.
- Nếu index/model không sẵn sàng, backend trả fallback để marketplace tiếp tục hoạt động.

## Xử lý lỗi

| Lỗi | Cách xử lý |
| --- | --- |
| `/health` báo `index_missing` | Chạy `python -m app.ingest` trong môi trường virtualenv. |
| Backend chatbot báo 503 | Kiểm tra FastAPI ở `8000`, llama.cpp ở `8080`, và secret trong hai `.env` giống nhau; sau đó restart backend. |
| llama.cpp không nạp model | Kiểm tra đường dẫn sau `-m` và tên `LLAMA_MODEL_NAME` trong `.env` (nếu đã đổi tên model). |
| Ingest tải model thất bại | Cần kết nối mạng một lần để tải embedding model; sau đó model nằm trong cache local. |
