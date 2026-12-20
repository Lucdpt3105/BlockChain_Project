# Krypt ArtMarket — AI service local

Đây là chatbot RAG chạy local: embedding, FAISS retrieval và LLM đều ở máy/VPS của project. Service không được mở ra browser; chỉ backend Express gọi endpoint `/chat` bằng shared secret.

AI service là tùy chọn. Không chạy nó thì marketplace vẫn dùng được, còn chatbot sẽ trả trạng thái chưa sẵn sàng.

## Phụ thuộc

- Python 3.12
- `llama-server` từ [llama.cpp](https://github.com/ggml-org/llama.cpp)
- Model GGUF phù hợp với llama.cpp, ví dụ `Qwen2.5-1.5B-Instruct-Q4_K_M.gguf`
- Backend marketplace đã được cấu hình theo [README ở thư mục gốc](../README.md)

## Cài đặt và tạo RAG index

Các bước dưới đây chỉ cần làm một lần. Nếu bạn đã có `.venv`, index và `llama-server`, chỉ cần chỉ định file GGUF và kiểm tra shared secret. Sau đó `npm run dev:local` ở thư mục gốc chạy các service trong một terminal. Khi dùng launcher, tắt các phiên frontend/backend đang chạy riêng trên cổng `3000` và `4002` trước.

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

Đặt file GGUF vào `models/` (thư mục này không commit), đặt `GGUF_FILE` bằng tên file trong `ai_service/.env`. Nếu file đã nằm ở nơi khác, đặt `GGUF_PATH` bằng đường dẫn tuyệt đối đến file. Launcher sẽ dùng đường dẫn này. Khi chạy từng service thủ công, terminal 1 chạy llama.cpp, chỉ bind loopback:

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

## Chuẩn bị chạy trên máy chủ Linux bằng Docker Compose

Đặt file GGUF vào `ai_service/models/`. Tạo `ai_service/.env` từ `.env.example`, đặt `GGUF_FILE` đúng tên file và tạo secret dài, ngẫu nhiên. Đặt cùng secret trong biến môi trường của backend. Không đưa GGUF, `.env` hoặc index vào Git.

```bash
cd ai_service
mkdir -p models
docker compose build
docker compose run --rm ai python -m app.ingest --check
docker compose run --rm ai python -m app.ingest
docker compose up -d
curl http://127.0.0.1:8000/health
```

Chỉ tiếp tục khi health trả `status: "ok"`, `rag_index_ready: true` và `model_ready: true`. Lần ingest đầu cần tải embedding model và có thể mất vài phút. Dữ liệu index và cache model được giữ trong Docker volumes. Sau khi sửa `knowledge/`, chạy lại lệnh ingest và `docker compose restart ai` để nạp index mới.

Nếu backend chạy **trên cùng máy chủ**, đặt `AI_BOT_URL=http://127.0.0.1:8000`. Nếu backend chạy trong Docker, kết nối nó vào cùng Docker network và dùng tên service `ai:8000`; không dùng địa chỉ loopback của container backend. Nếu backend ở nhà cung cấp khác, cần đường kết nối riêng có mã hóa và kiểm soát truy cập (ví dụ VPN/tunnel); không công bố cổng AI hoặc llama.cpp ra Internet. `AI_BOT_SHARED_SECRET` vẫn bắt buộc ở cả hai bên. File Compose chỉ bind cổng AI vào loopback máy chủ; llama.cpp chỉ nằm trong mạng Docker nội bộ.

`/health` không chứa secret nhưng chỉ nên truy cập nội bộ. Nếu model chưa sẵn sàng, xem `docker compose logs llama`; nếu thiếu index, chạy lại ingest. Backend trả 503 khi AI lỗi, không ảnh hưởng các chức năng marketplace. Chạy kiểm tra nhanh không cần tải model bằng `python -m unittest discover -s tests` trong `ai_service/`.

## Kiến trúc và giới hạn

```text
Browser → Express backend (:4002) → FastAPI RAG (:8000) → llama.cpp (:8080)
                                      └→ FAISS index + knowledge/
```

- `/chat` yêu cầu header `X-AI-Bot-Secret`; không gọi trực tiếp từ browser.
- Thông tin cụ thể của sàn dựa trên tài liệu `knowledge/`; nếu thiếu thì nói rõ chưa có thông tin. Câu hỏi kiến thức chung, ngoài lề và lời chào được trả lời bằng kiến thức sẵn có của model, kể cả khi không tìm thấy chunk phù hợp.
- Câu trả lời không hiển thị trích dẫn nguồn/tên file. Trường `citations` được giữ dưới dạng mảng rỗng để tương thích API. Backend ưu tiên Groq khi có `GROQ_API_KEY`; AI local được dùng khi chưa cấu hình Groq. Chat yêu cầu đăng nhập, giới hạn mỗi tài khoản 3 lượt trong 24 giờ trượt, lưu trong bảng `AssistantRequest`; lỗi dịch vụ không trừ lượt. Cần chạy migration Prisma trước khi dùng backend mới.
- Service từ chối seed phrase, private key và mật khẩu; không đưa tư vấn đầu tư hay dự đoán giá ETH.
- Nếu index/model không sẵn sàng, backend trả fallback để marketplace tiếp tục hoạt động.

## Xử lý lỗi

| Lỗi | Cách xử lý |
| --- | --- |
| `/health` báo `index_missing` | Chạy `python -m app.ingest` trong môi trường virtualenv. |
| Backend chatbot báo 503 | Kiểm tra FastAPI ở `8000`, llama.cpp ở `8080`, và secret trong hai `.env` giống nhau; sau đó restart backend. |
| llama.cpp không nạp model | Kiểm tra đường dẫn sau `-m` và tên `LLAMA_MODEL_NAME` trong `.env` (nếu đã đổi tên model). |
| Ingest tải model thất bại | Cần kết nối mạng một lần để tải embedding model; sau đó model nằm trong cache local. |
