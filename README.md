# Web3 Art Marketplace (Nền tảng Giao dịch Tranh & Ảnh Nghệ thuật NFT)

> **Mục đích:** Đồ án môn học Blockchain / Web3 - 100% sử dụng mạng thử nghiệm (Sepolia Testnet / Local Node) và các dịch vụ miễn phí (Free Tier). Dự án không sử dụng tiền thật và phục vụ hoàn toàn cho mục đích học tập.

---

## 📁 Cấu trúc Thư mục Chuẩn (Monorepo)

```text
BlockChain_Project/
├── smart_contract/             # Dự án Hardhat Smart Contracts (Solidity)
│   ├── contracts/              # Mã nguồn hợp đồng (ArtNFT.sol, ArtMarketplace.sol)
│   ├── scripts/                # Script deploy lên Localhost & Sepolia Testnet
│   ├── test/                   # Unit test hợp đồng
│   ├── hardhat.config.js       # Cấu hình mạng Hardhat / Sepolia
│   └── .env.example            # Mẫu biến môi trường smart contract
│
├── backend/                    # Backend API (Express.js + TypeScript + Modular Monolith)
│   ├── prisma/                 # PostgreSQL Prisma Schema & Migrations
│   ├── src/
│   │   ├── config/             # Cấu hình Prisma, Pinata IPFS, Provider
│   │   ├── common/             # Middlewares (Auth, ErrorHandler, Multer Upload)
│   │   ├── modules/            # Các module nghiệp vụ (auth, users, artworks, transactions)
│   │   ├── listeners/          # Lắng nghe sự kiện từ Blockchain đồng bộ về DB
│   │   └── server.ts           # Điểm khởi chạy server
│   ├── uploads/                # Lưu trữ thumbnail ảnh cục bộ
│   └── .env.example            # Mẫu biến môi trường backend
│
├── client/                     # Frontend DApp (React / Vite / Next.js)
│   ├── src/                    # Giao diện người dùng, kết nối ví MetaMask
│   └── .env.example            # Mẫu biến môi trường frontend
│
├── Myself/                     # Tài liệu thiết kế, ý tưởng và lộ trình dự án (myIdea.md, Phase.md)
├── docker-compose.yml          # Khởi chạy PostgreSQL cục bộ qua Docker
└── README.md                   # Tài liệu hướng dẫn dự án
```

---

## Luồng tích hợp hiện tại

Giao diện chính ở `client/src`; thư mục tham chiếu `client/pref` đã được xóa sau khi áp dụng phong cách.

Luồng: ký SIWE → tải ảnh/metadata → mint → xác minh receipt → đăng bán → mua bằng ví thứ hai → đồng bộ quyền sở hữu và lịch sử trong PostgreSQL. Bộ sưu tập đọc API không cần cài ví. Khi API tạm lỗi sau giao dịch, dùng **Đồng bộ lại**, không gửi lại giao dịch.

### Chạy bản tích hợp cục bộ

1. PostgreSQL: `docker compose up -d postgres_db` tại gốc. Không xóa volume.
2. Trong `smart_contract`: `npm run node -- --hostname 127.0.0.1`; cửa sổ khác chạy `npm run deploy:local` rồi `npm run export:frontend`.
3. Trong `backend`: `node scripts/local-prisma.cjs db push` (chỉ DB Docker của dự án; không thêm cờ xóa dữ liệu), `npm run build`, rồi `npm run dev:local`. Runner local lấy cấu hình DB từ container trong bộ nhớ, dùng lưu ảnh HTTP cục bộ và API cổng **4002**. Không dùng runner này khi triển khai công khai.
4. Trong `client`: `npm run dev -- --host 127.0.0.1 --port 3000 --strictPort`. Mở http://127.0.0.1:3000, MetaMask dùng mạng 31337.
5. Kiểm thử xuyên suốt: trong `backend`, `npm run test:integration`. Dùng tài khoản RPC cục bộ số 1/2, tạo dữ liệu kiểm thử được ghi rõ trong tên. Không dùng trên mạng công khai. `smart_contract/npm test` chạy kiểm thử contract.

`client/.env.example` và `backend/.env.example` liệt kê cấu hình triển khai. Bản production cần HTTPS, DB riêng và migration được quản lý, Pinata thật, JWT riêng, contract testnet và `DEPLOYMENT_BLOCK` đúng. Lưu cục bộ không phải IPFS công khai. Đồng bộ đọc bù lịch sử khi tải gallery; phù hợp dữ liệu đồ án, chưa tối ưu cho quy mô lớn hoặc nhiều API replica. Cần xử lý xác nhận nhiều block/reorg trước dùng ngoài testnet.

### Phiên kiểm tra riêng khi cổng mặc định đang được dùng

- Backend: `npm run build` rồi `node scripts/verify-local.cjs` trong `backend` (API 4004).
- Client: `node verify-local.mjs` trong `client`; mở http://127.0.0.1:3002 (proxy API 4004).
- Kiểm thử: `node scripts/verify-integration.cjs` trong `backend`. Chỉ dùng tài khoản Hardhat cục bộ, không dùng tiền thật.
- Nếu khởi động lại Hardhat nhưng giữ PostgreSQL: gallery bỏ qua NFT không còn tồn tại/không khớp URI trên chain mới. Khi mint trùng số token local, bản ghi cũ được giữ lại nhưng gỡ tokenId và chuyển PENDING; lịch sử cũ không bị xóa. Không áp dụng cơ chế này cho testnet công khai.

## Hướng dẫn cũ (tham khảo)

Các lệnh dưới đây chưa bao gồm triển khai contract và cấu hình tích hợp phía trên.

### 1. Khởi động Database (PostgreSQL)
```powershell
docker-compose up -d
```

### 2. Smart Contract (Hardhat)
```powershell
cd smart_contract
npm install
npx hardhat node
```

### 3. Backend (Express API)
```powershell
cd backend
npm install
npm run dev
```

### 4. Client (Frontend)
```powershell
cd client
npm install
npm run dev
```
