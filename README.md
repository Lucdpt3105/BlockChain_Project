# Krypt ArtMarket

Nền tảng marketplace NFT phục vụ mục đích học tập. Bản local gồm blockchain Hardhat, PostgreSQL, Express API và React/Vite. Chatbot RAG local là **tùy chọn**: marketplace vẫn chạy khi chưa khởi động AI service, chỉ riêng chức năng chatbot sẽ báo chưa sẵn sàng.

## Thành phần và cổng local

| Thành phần | Địa chỉ/cổng | Bắt buộc để dùng marketplace |
| --- | --- | --- |
| PostgreSQL (Docker) | `127.0.0.1:5432` | Có |
| Hardhat node | `127.0.0.1:8545` | Có |
| Backend Express | `127.0.0.1:4002` | Có |
| Frontend Vite | `127.0.0.1:3000` | Có |
| llama.cpp server | `127.0.0.1:8080` | Chỉ chatbot |
| AI service FastAPI | `127.0.0.1:8000` | Chỉ chatbot |

Luồng gọi API là: **trình duyệt → backend → AI service → llama.cpp**. Trình duyệt không gọi trực tiếp AI service hay llama.cpp.

## Điều kiện trước khi chạy

- Node.js LTS và npm
- Docker Desktop đang chạy
- MetaMask (để ký đăng nhập và giao dịch local)
- Python 3.12, chỉ khi muốn chạy chatbot AI
- `llama-server` từ llama.cpp và một model GGUF, chỉ khi muốn chatbot trả lời

Mở PowerShell tại thư mục gốc của repository và cài dependencies một lần:

```powershell
Set-Location H:\Programming\BlockChain_Project

Set-Location .\smart_contract
npm install

Set-Location ..\backend
npm install

Set-Location ..\client
npm install
```

## Chạy marketplace local

Mở các terminal riêng và giữ chúng chạy trong suốt quá trình dùng ứng dụng. Các bước dưới đây dùng một mạng Hardhat mới; không dùng private key Hardhat trên mạng thật.

### 1. Khởi động PostgreSQL

Tại thư mục gốc:

```powershell
docker compose up -d postgres_db
docker compose ps
```

Không chạy `docker compose down -v` nếu muốn giữ dữ liệu local.

### 2. Khởi động và deploy blockchain local

Terminal 1:

```powershell
Set-Location H:\Programming\BlockChain_Project\smart_contract
npm run node -- --hostname 127.0.0.1
```

Terminal 2, sau khi node đã báo lắng nghe ở cổng `8545`:

```powershell
Set-Location H:\Programming\BlockChain_Project\smart_contract
npm run deploy:local
npm run export:frontend
```

`export:frontend` cập nhật ABI và địa chỉ contract cho cả `client/` và `backend/`. Mỗi lần dừng/khởi động lại Hardhat node, blockchain local bị reset; hãy chạy lại cả hai lệnh deploy và export trước khi dùng app.

### 3. Tạo schema và chạy backend

Terminal 3:

```powershell
Set-Location H:\Programming\BlockChain_Project\backend
Copy-Item .env.example .env
node scripts/local-prisma.cjs db push
npm run build
npm run dev:local
```

`dev:local` tự dùng PostgreSQL trong container Docker của project, Hardhat tại `127.0.0.1:8545`, local storage và cổng `4002`. Vì vậy không cần sửa `DATABASE_URL`, `RPC_URL` hay contract address để chạy local theo hướng dẫn này.

> Nếu `backend/.env` đã tồn tại, không copy đè nó. Chỉ kiểm tra hoặc bổ sung các biến AI ở phần tùy chọn bên dưới.

### 4. Chạy frontend

Terminal 4:

```powershell
Set-Location H:\Programming\BlockChain_Project\client
npm run dev -- --host 127.0.0.1 --port 3000 --strictPort
```

Mở [http://127.0.0.1:3000](http://127.0.0.1:3000). Vite sẽ proxy `/api` và `/uploads` đến backend tại cổng `4002`; để `VITE_API_URL` trống khi chạy local.

### 5. Cấu hình MetaMask

Thêm mạng sau và import **một test account** mà `npm run node` in ra:

| Trường | Giá trị |
| --- | --- |
| Network name | Hardhat Local |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID | `31337` |
| Currency symbol | `ETH` |

Không dùng seed phrase/private key thật hoặc dùng test key này trên testnet/mainnet.

## Bật chatbot AI local (tùy chọn)

Chỉ thực hiện phần này sau khi marketplace ở trên đã chạy. Hướng dẫn chi tiết nằm ở [ai_service/README.md](ai_service/README.md).

Tóm tắt: tạo virtual environment Python, cài `requirements.txt`, tạo index RAG, đặt cùng `AI_BOT_SHARED_SECRET` trong `ai_service/.env` và `backend/.env`, rồi chạy lần lượt llama.cpp ở cổng `8080` và FastAPI ở cổng `8000`.

Backend phải có hai biến sau (giữ `AI_BOT_URL` chỉ ở loopback):

```dotenv
AI_BOT_URL=http://127.0.0.1:8000
AI_BOT_SHARED_SECRET=<cùng giá trị với ai_service/.env>
```

Sau đó khởi động lại `npm run dev:local` để backend đọc biến mới. Kiểm tra AI service tại [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health); `rag_index_ready` phải là `true`.

## Kiểm tra nhanh

Trước khi thao tác trên giao diện, kiểm tra các endpoint sau:

```powershell
Invoke-WebRequest http://127.0.0.1:4002/health
Invoke-WebRequest http://127.0.0.1:3000
```

Nếu bật AI:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
```

Để chạy test contract, dùng terminal khác trong `smart_contract/`:

```powershell
npm test
```

Integration test backend tạo artwork test, yêu cầu PostgreSQL, Hardhat node, contract đã deploy/export và backend local đang chạy:

```powershell
Set-Location H:\Programming\BlockChain_Project\backend
npm run test:integration
```

## Khi cổng mặc định đang bận

Repository có một bộ cổng tách riêng để kiểm tra, không đụng vào backend đang chạy ở `4002`:

```powershell
# Terminal backend verification
Set-Location H:\Programming\BlockChain_Project\backend
npm run build
node scripts/verify-local.cjs       # API 4004

# Terminal frontend verification
Set-Location H:\Programming\BlockChain_Project\client
$env:LOCAL_API_PORT = '4004'
npm run dev -- --host 127.0.0.1 --port 3002 --strictPort
```

Sau đó có thể mở `http://127.0.0.1:3002`. Script integration tương ứng dùng API `4004`:

```powershell
Set-Location H:\Programming\BlockChain_Project\backend
node scripts/verify-integration.cjs
```

## Lỗi thường gặp

| Triệu chứng | Cách xử lý |
| --- | --- |
| Backend không kết nối DB | Bật Docker Desktop, chạy `docker compose up -d postgres_db`, rồi chạy lại `node scripts/local-prisma.cjs db push`. |
| MetaMask báo sai mạng hoặc backend không đọc contract | Chuyển MetaMask sang chain `31337`; đảm bảo Hardhat node còn chạy, rồi deploy và export lại contract. |
| Contract address là `null` | Chưa deploy local, hoặc quên `npm run export:frontend`. |
| Frontend không gọi được API | Đảm bảo backend đang ở `4002`, frontend ở `3000`, và `VITE_API_URL` không được set khi chạy local. |
| Chatbot trả 503 | Marketplace vẫn hoạt động. Kiểm tra FastAPI `8000`, llama.cpp `8080`, index RAG, và secret giống nhau ở hai file `.env`. |
| Sau khi restart Hardhat gallery bị lệch dữ liệu | Hardhat local đã reset chain. Deploy/export lại và tạo dữ liệu mới; dữ liệu PostgreSQL cũ có thể không còn khớp chain mới. |

## Cấu trúc repository

```text
smart_contract/    Hardhat, Solidity, deployment scripts
backend/           Express + TypeScript + Prisma
client/            React + Vite
ai_service/        FastAPI, FAISS RAG và llama.cpp integration
docker-compose.yml PostgreSQL local
```

Đây là cấu hình local phục vụ học tập. Triển khai công khai cần HTTPS, PostgreSQL riêng, migration được quản lý, JWT/secret mới, IPFS/Pinata thật, contract testnet và cấu hình `DEPLOYMENT_BLOCK` chính xác.
