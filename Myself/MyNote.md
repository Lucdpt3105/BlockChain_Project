Định hướng là project này phải hoàn toàn lên internet được và có thể thực hiện hóa được mà không cần mình phải mất tiền thật ngoài đời

Bây giờ:
- [x] Bước 1 (Chuẩn hóa cấu trúc thư mục): Đã tổ chức lại repo thành 3 thư mục rõ ràng: smart_contract/, backend/ (đã tạo đầy đủ khung Modular Monolith), và client/. Tạo docker-compose.yml và .env.example cho từng phần.
- [x] Bước 2 (Smart Contracts): Tận dụng thành công bộ khung Hardhat 3 từ TESTNET sang smart_contract/. Đã cài @openzeppelin/contracts, hoàn thiện ArtNFT.sol & ArtMarketplace.sol, viết bộ Unit Test (passed 100%) và tự động xuất ABI sang client & backend qua scripts/export-frontend.mjs.
- [ ] Bước 3 (Backend & Xử lý Ảnh): Dựng khung Express + Prisma + API upload ảnh xử lý bằng Sharp và Pinata IPFS.
- [ ] Bước 4 (Frontend UI): Thiết kế giao diện upload ảnh và sàn giao dịch tranh NFT.
