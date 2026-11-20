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

## 🚀 Hướng Dẫn Chạy Môi Trường Cục Bộ (Local)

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
