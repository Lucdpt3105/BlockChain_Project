Dưới đây là bản đặc tả sơ bộ cho MVP (Minimum Viable Product) của dự án Nền tảng Giao dịch Tranh & Ảnh Nghệ thuật NFT (Web3 Art Marketplace).
Tài liệu này được thiết kế chuẩn mực để nhóm bạn dùng làm tài liệu khởi tạo dự án, phân chia công việc và đưa trực tiếp vào báo cáo đồ án.

1. Tổng quan Kiến trúc Hệ thống (Hybrid Web2.5 / Web3)

Hệ thống áp dụng mô hình Modular Monolith cho phần Backend và DApp cho lớp tài sản. MVP tập trung vào đăng nhập bằng ví, upload tác phẩm, mint NFT, niêm yết, mua bán bằng Sepolia ETH và chuyển quyền sở hữu.
• Lớp Giao diện (Frontend): Next.js (App Router) kết nối trực tiếp với ví tiền mã hóa (MetaMask) và gọi REST API tới Backend.
• Lớp Xử lý Nghiệp vụ (Backend): Express.js tổ chức theo từng Module độc lập, vừa phục vụ API tốc độ cao, vừa chạy tiến trình ngầm (Event Listener) để đồng bộ dữ liệu từ Blockchain về Database.
• Lớp Dữ liệu (Web2 Storage): PostgreSQL lưu dữ liệu tác phẩm, người dùng, listing và giao dịch. MVP chưa cần Redis.
• Lớp Tài sản & Lưu trữ Phi tập trung (Web3 Storage & Logic): Pinata (IPFS) lưu trữ metadata và file ảnh; Smart Contract (Solidity) trên mạng Ethereum Sepolia quản lý quyền sở hữu NFT và thanh toán bằng Sepolia ETH.
Project cũng phải thiết kế chuẩn SEO nextjs
2. Tech Stack & Hệ sinh thái Thư viện Chuẩn

Mọi tác vụ kỹ thuật đều sử dụng thư viện chuẩn công nghiệp thay vì viết code thủ công:

A. Blockchain & Smart Contracts

• Môi trường phát triển: Hardhat (chạy mạng ảo Localhost khi code và deploy lên mạng thử nghiệm Ethereum Sepolia).
• Ngôn ngữ & Chuẩn hợp đồng: Solidity kết hợp OpenZeppelin (ERC721URIStorage cho tranh NFT, Ownable/AccessControl cho quyền quản trị và ReentrancyGuard chống tấn công rút tiền).
• Lưu trữ phi tập trung: IPFS thông qua Pinata SDK.

B. Frontend (Next.js + TypeScript)

• Giao diện & Component: Tailwind CSS, shadcn/ui, Lucide React (Icons), Sonner (Toast notifications).
• Kết nối Ví & Blockchain: Wagmi + Viem (hoặc Ethers.js v6) kết hợp RainbowKit (tạo nút kết nối ví MetaMask và tự động chuyển mạng Sepolia cực đẹp).
• Quản lý State & Data Fetching: Zustand (lưu state toàn cục) + TanStack Query & Axios (gọi API và cache dữ liệu).
• Form & Validation: React Hook Form + Zod.

C. Backend (Express.js + TypeScript)

• Database & ORM: PostgreSQL + Prisma ORM.
• Rate Limit: Express-rate-limit.
• Xác thực: SIWE (Sign-In with Ethereum) + Jsonwebtoken (JWT). Không cần Bcryptjs vì không có đăng nhập bằng mật khẩu.
• Xử lý File & Ảnh: Multer (nhận file upload) + Sharp (nén ảnh tạo bản xem trước có đóng dấu mờ/độ phân giải thấp để trưng bày, giữ bản gốc độ phân giải cao đẩy lên IPFS).
• Bảo mật, Log & Docs: Helmet, Cors, Winston (ghi log), Swagger UI Express (tài liệu API tự động).

3. Cấu trúc Thư mục Monorepo Chuẩn - 

text
web3-art-marketplace/
├── smart-contracts/              # Dự án Hardhat
│   ├── contracts/
│   │   ├── ArtNFT.sol            # Hợp đồng đúc tranh chuẩn ERC-721
│   │   └── ArtMarketplace.sol    # Hợp đồng niêm yết, mua bán & chia hoa hồng
│   ├── scripts/                  # Script deploy lên Localhost & Sepolia
│   └── test/                     # Unit test Smart Contract bằng Chai/Mocha
│
├── backend/                      # Express Modular Monolith
│   ├── prisma/
│   │   └── schema.prisma         # Định nghĩa bảng PostgreSQL
│   ├── src/
│   │   ├── config/               # Cấu hình Prisma, Pinata, Blockchain Provider
│   │   ├── common/               # Middlewares (Auth, ErrorHandler, Upload)
│   │   ├── modules/              # CÁC MODULE NGHIỆP VỤ ĐỘC LẬP
│   │   │   ├── auth/             # Đăng nhập bằng ví (SIWE) & JWT
│   │   │   ├── users/            # Hồ sơ và địa chỉ ví
│   │   │   ├── artworks/         # Upload ảnh, đẩy IPFS, quản lý tác phẩm
│   │   │   └── transactions/     # Đồng bộ listing, mua bán và lịch sử giao dịch
│   │   ├── listeners/            # Lắng nghe Event từ Smart Contract đồng bộ về DB
│   │   └── server.ts
│   └── Dockerfile
│
├── frontend/                     # Next.js App Router
│   ├── src/
│   │   ├── app/                  # Các trang (Trang chủ, Chi tiết tranh, Đăng bán, Hồ sơ)
│   │   ├── components/           # UI components từ shadcn/ui & Web3 Connect Button
│   │   ├── hooks/                # Custom hooks gọi API (TanStack Query) & Contract (Wagmi)
│   │   ├── store/                # Zustand stores
│   │   └── lib/                  # Cấu hình Axios, ABI Smart Contract, Zod schemas
│   └── Dockerfile
│
└── docker-compose.yml            # Chạy đồng bộ Postgres, Backend, Frontend ở Local
Hãy thận trọng khi sử dụng mã.

4. Luồng Nghiệp vụ Cốt lõi (End-to-End Flows)


Luồng 1: Đăng nhập & Nhận tiền dùng thử (Faucet)

1. Người dùng bấm Connect Wallet trên Next.js và ký xác nhận tin nhắn đăng nhập (SIWE).
2. Backend xác thực chữ ký, tạo bản ghi trong Users và trả về JWT Token.
3. Người dùng lấy Sepolia ETH từ faucet công khai hoặc được cấp thủ công khi demo.
4. Không triển khai token riêng hoặc faucet token trong MVP.

Luồng 2: Nghệ sĩ Đăng bán Tranh/Ảnh

1. Nghệ sĩ điền tên tranh, mô tả, giá bán (tính bằng Sepolia ETH) và chọn file ảnh trên Next.js.
2. Frontend gửi form lên Backend (POST /api/artworks). Backend dùng Sharp tạo một bản ảnh thumbnail nhẹ để hiển thị ngoài trang chủ, đồng thời đẩy file ảnh gốc và file JSON metadata lên Pinata (IPFS) để nhận về mã ipfs_cid.
3. Frontend nhận lại ipfs_cid và kích hoạt ví MetaMask của nghệ sĩ gọi hàm mintAndList(ipfs_cid, price) trên Smart Contract.
4. Giao dịch thành công trên Blockchain, Event Listener ở Backend bắt được sự kiện ItemListed, tự động cập nhật token_id và chuyển trạng thái bức tranh trong PostgreSQL thành LISTED.

Luồng 3: Mua bán & Chuyển giao Quyền sở hữu

1. Người mua lướt trang chủ từ PostgreSQL, chọn bức tranh và bấm "Mua ngay".
2. Ví MetaMask của người mua gọi hàm buyItem(tokenId) và thanh toán bằng Sepolia ETH.
3. Smart Contract chuyển tiền cho nghệ sĩ, giữ phí nền tảng nếu có, và chuyển quyền sở hữu NFT sang ví người mua.
4. Event Listener bắt sự kiện ItemSold, ghi lịch sử vào Transactions và cập nhật chủ sở hữu trong PostgreSQL. File ảnh có thể được xem/tải từ IPFS trong phạm vi demo học tập.

5. Phạm vi MVP và quy tắc Smart Contract

### Chức năng bắt buộc

1. Kết nối ví và đăng nhập bằng SIWE.
2. Upload ảnh và metadata lên IPFS.
3. Mint NFT và liên kết NFT với metadata URI.
4. Niêm yết NFT với giá bằng Sepolia ETH.
5. Hủy listing và mua NFT.
6. Chuyển NFT cho người mua sau khi thanh toán thành công.
7. Hiển thị danh sách tác phẩm, trạng thái listing và lịch sử giao dịch.

### Quy tắc cần chốt trước khi code

• Chỉ chủ sở hữu NFT mới được niêm yết hoặc hủy listing.
• Mỗi NFT chỉ có tối đa một listing đang hoạt động.
• Giá phải lớn hơn 0.
• Marketplace giữ phí cố định, ví dụ 5%, và chuyển phí về `feeRecipient`.
• Contract có `ReentrancyGuard`, `Ownable` và kiểm tra giá trị thanh toán.
• Các thao tác quan trọng phát event có đủ `tokenId`, địa chỉ ví và giá.
• Lưu `txHash`, `blockNumber` và trạng thái xác nhận để backend đồng bộ an toàn.

6. Chuyển giữa mạng local và Sepolia

Không hard-code network hoặc địa chỉ contract. Dùng biến môi trường cho Hardhat, backend và frontend:

```env
# frontend/.env.local
NEXT_PUBLIC_CHAIN=sepolia
NEXT_PUBLIC_MARKETPLACE_ADDRESS=0x...
NEXT_PUBLIC_NFT_ADDRESS=0x...

# backend/.env
CHAIN=sepolia
RPC_URL=https://sepolia.infura.io/v3/<PROJECT_ID>
DEPLOYER_PRIVATE_KEY=<chỉ dùng ví testnet>
```

• Khi phát triển: chạy `npx hardhat node`, deploy vào `localhost`, dùng RPC `http://127.0.0.1:8545` và địa chỉ contract local.
• Khi demo Sepolia: deploy lại contract bằng `--network sepolia`, cập nhật địa chỉ contract vào `.env`, cấu hình Wagmi/RainbowKit dùng `sepolia` và chuyển MetaMask sang Sepolia.
• Không dùng private key chứa tài sản thật. Ví deploy Sepolia phải là ví riêng, chỉ chứa test ETH.
• Mỗi network có địa chỉ contract và dữ liệu database riêng; không dùng địa chỉ local trên Sepolia.
• Frontend kiểm tra `chain.id`; nếu sai mạng thì hiển thị nút chuyển sang Sepolia thay vì gửi transaction.

Quy trình demo:

1. Deploy contract lên Sepolia và lưu địa chỉ cùng deployment artifact.
2. Lấy Sepolia ETH từ faucet công khai cho ví deploy và ví demo.
3. Cập nhật biến môi trường rồi khởi động backend/frontend.
4. Trong MetaMask chọn Sepolia, connect wallet và thực hiện mint/list/buy.
5. Dùng Sepolia Etherscan kiểm tra transaction và event.

7. Kiến trúc Triển khai & Vận hành (Dev vs Prod)


Thành phần	Môi trường Phát triển (Local)	Môi trường Triển khai (Cloud Miễn phí)
Frontend	Container nextjs_web (localhost:3000)	Vercel (Auto-deploy từ GitHub)
Backend	Container express_api (localhost:4000)	Cần hướng dẫn tối ưu dưới 4 đô cho fly.io (Chạy từ Dockerfile + Cron-job ping /health chống ngủ đông)
PostgreSQL	Container postgres_db (port 5432)	 Neon
Blockchain	Mạng ảo Hardhat Node (localhost:8545)	Mạng thử nghiệm Ethereum Sepolia
Lưu trữ File	Pinata IPFS (Testnet API Key)	Pinata IPFS (Free Tier 1GB)
Faucet	ETH testnet lấy thủ công từ Sepolia faucet; không tự động gửi tiền từ backend trong MVP

8. Kiểm thử và tiêu chí hoàn thành

• Smart contract có unit test cho mint, list, cancel, buy, phí, quyền truy cập, giá trị thanh toán sai và listing đã hủy.
• Backend có test xác thực SIWE, upload metadata và xử lý event không ghi trùng.
• Frontend xử lý rõ trạng thái sai mạng, transaction pending, success và failure.
• Demo hoàn chỉnh khi hai ví testnet có thể mint, niêm yết và mua một tác phẩm trên Sepolia.
