# Roadmap bàn giao — Web3 Art Marketplace + AI RAG

## 1. Mục tiêu chốt

Hoàn thành một NFT Art Marketplace có thể truy cập trên Internet, chỉ dùng testnet và
free tier. Người dùng có thể upload tác phẩm, mint NFT, niêm yết, hủy niêm yết và
mua NFT bằng Sepolia ETH. Website có trợ lý AI RAG trả lời câu hỏi dựa trên tài liệu
của dự án và dữ liệu marketplace.

### Kiến trúc đích

```text
Browser + MetaMask
  ├─ Vercel: React/Vite client
  ├─ Fly.io: Express API, auth, upload, event sync
  │    ├─ Neon PostgreSQL
  │    ├─ Pinata IPFS
  │    └─ Oracle AI Bot qua API có shared secret
  └─ Sepolia: ArtNFT + ArtMarketplace

Oracle Always Free VM
  └─ Bot API + RAG index + model nhỏ chạy local
```

Sepolia là mạng test công khai; contract, database và các ví demo của dự án là riêng.
Không tự vận hành blockchain private/public node cho đồ án này.

### Ràng buộc bắt buộc

- Không dùng ETH thật, chỉ dùng Hardhat Local và Sepolia test ETH.
- Không commit private key, seed phrase, `DATABASE_URL`, Pinata token, JWT secret,
  RPC key hoặc shared secret.
- Backend không được giữ private key của người dùng; người dùng ký giao dịch bằng MetaMask.
- Mọi thay đổi contract phải có test; không sửa ABI đang dùng mà không cập nhật client/backend.
- Không xóa code/chức năng đang chạy khi chưa kiểm tra import và build/test.
- Free tier có giới hạn và có thể thay đổi; cấu hình hạ tầng phải dùng env vars, không hard-code URL/secret.

---

## 2. Trạng thái hiện tại đã xác nhận

| Hạng mục | Trạng thái | Ghi chú |
| --- | --- | --- |
| Monorepo và Docker PostgreSQL local | Hoàn thành | `smart_contract/`, `backend/`, `client/` |
| `ArtNFT.sol`, `ArtMarketplace.sol` | Hoàn thành | Mint, list, cancel, buy, phí sàn, event |
| Unit test contract | Hoàn thành | 3 test pass: mint, list/buy, cancel |
| Local Hardhat deploy/export ABI | Hoàn thành | Export ABI/address sang client và backend |
| Backend Express/Prisma/upload/Pinata fallback | Có khung và chạy local | Health check + listener local hoạt động |
| Frontend local marketplace | Có bản MVP | Connect MetaMask, mint URI, approve/list, buy/cancel; build pass |
| Upload từ UI vào backend/Pinata | Chưa hoàn tất | UI hiện mới nhập metadata URI thủ công |
| SIWE/JWT từ UI | Chưa hoàn tất | Backend có module, client chưa nối flow |
| E2E hai ví trên local | Chưa xác nhận | Phải test trước khi lên Sepolia |
| Sepolia / hosting public | Chưa làm | Là mục tiêu tiếp theo |
| AI RAG bot | Chưa làm | Là phần tăng điểm |

---

## 3. Phase A — Hoàn thiện local MVP trước khi deploy

### A1. Kiểm tra E2E local bằng hai ví

Mục tiêu: chứng minh luồng blockchain trước khi chạm vào cloud.

1. Chạy `npm run node` trong `smart_contract/`.
2. Deploy local và export ABI/address.
3. Import hai private key test Hardhat vào MetaMask (chỉ dùng local).
4. Ví A: mint NFT → approve → list giá thử nghiệm.
5. Ví B: mua NFT.
6. Xác nhận owner token đổi sang ví B, listing inactive, backend listener ghi/sync đúng.
7. Ví A hoặc admin: test cancel listing trên token khác.

Tiêu chí nghiệm thu:

- Không có giao dịch giả tạo trong DB khi MetaMask reject hoặc transaction revert.
- Reload client vẫn đọc đúng owner/listing từ chain.
- Ghi lại lỗi/revert nếu có và sửa trước phase sau.

### A2. Nối frontend với backend upload và auth

Mục tiêu: người dùng không phải tự nhập metadata URI trong demo cuối.

- Đọc trước routes/controller hiện có; không tự đổi request/response nếu chưa kiểm tra.
- Tạo màn hình Create Artwork: title, description, giá dự kiến, file ảnh.
- Gọi backend upload: xử lý thumbnail/watermark, upload Pinata hoặc local simulator, trả CID/metadata URI.
- Gọi MetaMask `mintArtwork(recipient, metadataUri)`.
- Chỉ ghi token ID/tx hash vào DB sau receipt thành công.
- Nối nonce → ký SIWE → JWT vào client; JWT không chứa private key.
- Hiển thị pending/success/rejected/revert và nút retry phù hợp.

Tiêu chí nghiệm thu:

- Một tác phẩm upload từ UI có thumbnail, metadata CID, token ID và tx hash nhất quán.
- Backend API có tài liệu ngắn: endpoint, input, output, lỗi phổ biến.

### A3. Làm event sync có thể phục hồi

Mục tiêu: backend không mất dữ liệu khi restart hoặc dịch vụ free-tier sleep.

- Lưu block đã xử lý / cursor theo network và contract.
- Khi khởi động, backfill event từ block cursor đến latest rồi mới subscribe live.
- Idempotent cho ItemListed, ItemCanceled, ItemSold.
- Có retry giới hạn/backoff khi RPC lỗi; log rõ network, block, tx hash.
- Không dùng `Date.now()` làm tx hash thay thế.

Tiêu chí nghiệm thu:

- Restart backend không tạo Transaction trùng.
- Có thể rebuild trạng thái listing từ event history.

---

## 4. Phase B — Chuẩn bị và deploy Sepolia

Mục tiêu: chạy cùng source code trên Hardhat Local (`31337`) và Sepolia (`11155111`).

### B1. Multi-network configuration

- Sửa `smart_contract/scripts/export-frontend.mjs`: không hard-code
  `chain-31337`; export theo network/chain ID được truyền vào script.
- Bổ sung script rõ ràng, ví dụ `export:local` và `export:sepolia`.
- Client đọc chain ID và contract address từ file export/env phù hợp, không cố định Hardhat Local.
- Backend dùng `RPC_URL`, `NFT_CONTRACT_ADDRESS`, `MARKETPLACE_CONTRACT_ADDRESS` từ environment.
- Giữ `.env.example` không chứa secret; tạo checklist env cho local/staging/production.

### B2. Deploy Sepolia

- Dùng một ví deploy riêng, không dùng ví cá nhân/mainnet.
- Lấy RPC URL Sepolia từ provider và test ETH từ faucet.
- Lưu `SEPOLIA_RPC_URL` và `SEPOLIA_PRIVATE_KEY` bằng Hardhat keystore hoặc CI secret, không ghi file source.
- Chạy test, deploy Ignition lên Sepolia, export ABI/address Sepolia.
- Verify contract trên explorer nếu tooling/provider hỗ trợ.
- Tạo hai ví demo (artist/buyer), nạp test ETH, chạy full flow mint → list → buy.

Tiêu chí nghiệm thu:

- Có file tài liệu ghi deployment address, deploy transaction, chain ID `11155111`, ngày deploy và link explorer.
- Không có secret trong git history hoặc frontend bundle.

---

## 5. Phase C — Deploy web public

### C1. Database và backend trên Fly.io

- Dùng Neon PostgreSQL free-tier cho database; không mang Docker local volume lên cloud.
- Tạo `backend/Dockerfile`, `.dockerignore`, `fly.toml` và health check `/health`.
- Fly app chỉ chạy API/listener, bind `0.0.0.0:$PORT`.
- Set secrets trên Fly dashboard/CLI:
  `DATABASE_URL`, `JWT_SECRET`, `CLIENT_URL`, `RPC_URL`,
  `NFT_CONTRACT_ADDRESS`, `MARKETPLACE_CONTRACT_ADDRESS`, Pinata credentials,
  `AI_BOT_URL`, `AI_BOT_SHARED_SECRET`.
- Chạy Prisma migration trên database cloud bằng quy trình deploy rõ ràng.
- CORS chỉ cho phép URL Vercel production và localhost khi development.
- Thiết lập rate limit cho auth, upload và chat proxy.

### C2. Frontend public

- Deploy `client/` lên Vercel (hoặc static hosting tương đương), cấu hình build Vite.
- Set `VITE_API_URL`, target chain ID và contract config Sepolia tại build time.
- Không đặt API secret trong biến `VITE_*`; các biến này lộ ra browser.
- Cấu hình custom domain chỉ khi có domain; URL host miễn phí là đủ cho đồ án.
- Test từ cửa sổ ẩn danh: connect MetaMask Sepolia, upload, mint, list, buy.

Tiêu chí nghiệm thu:

- Frontend/API có HTTPS public.
- Health endpoint, CORS, upload và blockchain flow hoạt động từ Internet.
- Khi Fly restart, event sync backfill đúng.

---

## 6. Phase D — AI RAG bot trên Oracle Always Free

Mục tiêu: bot nhẹ, hữu ích cho marketplace và có thể giải thích rõ cơ chế dự án.

### D1. Hạ tầng Oracle

- Tạo Oracle Always Free Ampere A1 VM (Ubuntu ARM64), ưu tiên 1–2 OCPU và 6–12 GB RAM.
- Nếu hết capacity, thử availability domain khác hoặc chờ; không tự nâng cấp resource trả phí.
- Cài Docker Compose, firewall tối thiểu, SSH key login, update hệ điều hành.
- Chỉ mở 80/443; không public database/vector store.
- Cấu hình HTTPS với Caddy/Nginx và domain/subdomain nếu có.
- Ghi nhận rủi ro Always Free VM có thể bị reclaim khi idle; có backup script/index/source documents.

### D2. Bot service

Tạo thư mục độc lập `ai_service/` (khuyến nghị Python + FastAPI):

```text
ai_service/
├── app/                 # API chat và RAG logic
├── knowledge/           # tài liệu được duyệt để index
├── scripts/ingest.py    # chunk + embedding + build index
├── data/                # SQLite/vector index; không commit index lớn
├── Dockerfile
├── docker-compose.yml
└── README.md
```

- Model local nhỏ (1.5B–3B quantized GGUF) qua `llama.cpp`/Ollama; CPU inference chậm nhưng đủ demo.
- Embedding model nhỏ, index local SQLite + FAISS/HNSW; chưa cần vector DB cloud.
- Nguồn RAG ban đầu: README, hướng dẫn mint/list/buy, FAQ, mô tả contract, giới hạn bảo mật/testnet.
- Chỉ trả lời tiếng Việt mặc định; câu trả lời phải kèm tên nguồn/chunk dùng để trả lời.
- Không bịa giá ETH, không đưa lời khuyên đầu tư, không nhận seed phrase/private key.
- Giới hạn input/output, timeout và số request/IP để tránh quá tải VM.

### D3. Tích hợp bot vào web

- Client gửi `POST /api/assistant/chat` đến Fly, không gọi Oracle trực tiếp.
- Fly xác thực/rate limit/proxy request đến Oracle qua `AI_BOT_URL` và shared secret/HMAC.
- Oracle từ chối request thiếu shared secret.
- Nếu bot timeout/down, client hiển thị fallback: link FAQ và thông báo thử lại; marketplace vẫn hoạt động.
- Thêm widget chat gọn ở UI, có loading/error/source references.

Tiêu chí nghiệm thu:

- Bot trả lời đúng ít nhất 15 câu hỏi kịch bản: NFT là gì, cách mint, list, buy,
  cancel, phí sàn, MetaMask sai mạng, Sepolia, IPFS, quyền riêng tư.
- Câu trả lời bám tài liệu project, không trả lời chung chung khi không có context.
- Bot không làm lộ secret và không chặn luồng marketplace khi lỗi.

---

## 7. Phase E — QA, demo và báo cáo

### Test bắt buộc

1. Contract tests pass.
2. Backend build/typecheck pass.
3. Client production build pass.
4. E2E local hai ví pass.
5. E2E Sepolia hai ví pass.
6. Upload ảnh, mint, list, cancel, buy, reload trang và backend restart.
7. AI RAG: 15 câu hỏi có đáp án mong đợi và kiểm tra source citations.
8. Kiểm tra git: không có `.env`, private key, API key, database URL, index/model lớn hay `node_modules`.

### Tài liệu/bằng chứng cần nộp

- Architecture diagram và sequence: upload → metadata → mint → list → buy → event sync.
- Database schema Prisma.
- Danh sách Sepolia contract address + link explorer.
- Link frontend public, API health endpoint và video/screenshot demo hai ví.
- Mô tả AI RAG: nguồn dữ liệu, chunking, embedding, model, giới hạn và biện pháp bảo mật.
- Known limitations: testnet, chưa audit contract, IPFS public, free-tier sleep/capacity,
  local AI bot không phải tư vấn tài chính.

## Definition of Done

- Người dùng Internet mở frontend HTTPS, kết nối MetaMask Sepolia và hoàn tất mint → list → buy bằng hai ví demo.
- Backend public đồng bộ dữ liệu chain ổn định sau restart.
- Bot AI RAG trả lời các câu hỏi marketplace dựa trên nguồn nội bộ, có giới hạn an toàn.
- Toàn bộ project có thể dựng lại từ README mà không cần secret trong repository.
