Định hướng là project này phải hoàn toàn lên internet được và có thể thực hiện hóa được mà không cần mình phải mất tiền thật ngoài đời

Bây giờ:
- [x] Bước 1 (Chuẩn hóa cấu trúc thư mục): Đã tổ chức lại repo thành 3 thư mục rõ ràng: smart_contract/, backend/ (đã tạo đầy đủ khung Modular Monolith), và client/. Tạo docker-compose.yml và .env.example cho từng phần.
- [x] Bước 2 (Smart Contracts): Hoàn thiện bộ khung Hardhat 3 trong smart_contract/. Đã cài @openzeppelin/contracts, hoàn thiện ArtNFT.sol & ArtMarketplace.sol, viết bộ Unit Test (passed 100%) và tự động xuất ABI sang client & backend qua scripts/export-frontend.mjs.
- [x] Bước 3 (Backend & Xử lý Ảnh): Dựng hoàn chỉnh kiến trúc Express + TypeScript + Prisma ORM + Multer. Tích hợp Sharp nén ảnh thumbnail có watermark bảo vệ bản quyền, tích hợp Pinata IPFS (kèm Local IPFS Simulator $0 chạy offline không lỗi). Hoàn thiện API Upload, Auth (SIWE/JWT), Users, và Event Listener đồng bộ Blockchain. Đã pass kiểm tra TypeScript 100%.
- [x] Bước 4 (Frontend UI): Thiết kế giao diện upload ảnh và sàn giao dịch tranh NFT.
- tls là transport layer security, giúp hỗ trợ bảo mật
cdn là mạng lưới máy chủ đặt ở nhiều nơi trên thế giới
- giảm tải cho máy chủ gốc
+ giúp website tải nhanh hơn, chịu được lượng truy cập lớn