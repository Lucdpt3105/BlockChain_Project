
### Phase 0 - Chốt phạm vi và chuẩn bị môi trường

Mục tiêu:

• Chốt MVP: mint, list, cancel, buy và lịch sử giao dịch.
• Tạo repository/monorepo, `.env.example`, `.gitignore` và quy ước thư mục.
• Cài Node.js, Hardhat, PostgreSQL, Docker và các dependency chính.
• Tạo hai ví testnet riêng: ví deploy/quản trị và ví người mua.

Đầu ra:

• Project chạy được ở local.
• Không có secret thật trong source code.
• Có danh sách biến môi trường cần thiết.

### Phase 1 - Smart Contract NFT

Mục tiêu:

• Viết `ArtNFT.sol` dựa trên ERC-721/ERC721URIStorage.
• Implement mint NFT với metadata URI.
• Giới hạn quyền mint và phát event `ArtworkMinted`.
• Thêm các kiểm tra quyền truy cập và token ID.

Đầu ra:

• Contract compile thành công.
• Unit test cho mint thành công, mint sai quyền và URI không hợp lệ.

### Phase 2 - Smart Contract Marketplace

Mục tiêu:

• Implement listing, cancel listing và buy bằng Sepolia ETH.
• Chuyển NFT và phân phối tiền trong cùng transaction.
• Thêm phí nền tảng, `feeRecipient`, `Ownable` và `ReentrancyGuard`.
• Phát event `ItemListed`, `ItemCanceled` và `ItemSold`.

Đầu ra:

• Unit test đầy đủ cho các luồng thành công và thất bại.
• Test trường hợp mua trùng, giá sai, listing đã hủy và không đủ ETH.

### Phase 3 - Deploy local và kiểm thử tích hợp blockchain

Mục tiêu:

• Chạy Hardhat node và deploy các contract vào local network.
• Viết deployment script có thể chạy lặp lại.
• Lưu địa chỉ contract và ABI theo từng network.
• Kiểm tra mint, list, cancel và buy bằng hai tài khoản Hardhat.

Đầu ra:

• Có thể dựng lại blockchain local từ đầu bằng một vài lệnh.
• Frontend hoặc script mẫu thực hiện được một giao dịch hoàn chỉnh.

### Phase 4 - Backend và Database

Mục tiêu:

• Tạo Prisma schema cho User, Artwork, Listing và Transaction.
• Implement SIWE nonce, xác thực chữ ký và JWT.
• Implement API upload ảnh/metadata lên Pinata.
• Lưu CID, token ID, transaction hash và trạng thái đồng bộ.
• Viết event listener có thể xử lý event lặp lại mà không ghi trùng.

Đầu ra:

• API có Swagger hoặc tài liệu request/response.
• Có migration, seed dữ liệu mẫu và health check.
• Backend không giữ private key của người dùng.

### Phase 5 - Frontend MVP

Mục tiêu:

• Tạo các trang Home, Artwork Detail, Create Artwork và Profile.
• Kết nối MetaMask bằng Wagmi/RainbowKit.
• Implement luồng upload, mint, list, cancel và buy.
• Hiển thị rõ ví sai mạng, transaction pending, thành công và thất bại.
• Đọc dữ liệu artwork/listing từ backend và trạng thái giao dịch từ blockchain.

Đầu ra:

• Một người dùng có thể upload và mint.
• Một người dùng khác có thể xem listing và mua NFT.

### Phase 6 - Hoàn thiện đồng bộ và xử lý lỗi

Mục tiêu:

• Xử lý transaction bị reject, revert, timeout và RPC lỗi.
• Thêm cơ chế retry có giới hạn cho event listener.
• Kiểm tra trạng thái transaction sau khi frontend reload.
• Đảm bảo database có thể rebuild dữ liệu từ event hoặc deployment history.

Đầu ra:

• Không tạo listing hoặc transaction giả khi blockchain transaction thất bại.
• Event listener chạy lại không tạo bản ghi trùng.

### Phase 7 - Deploy Sepolia và demo

Mục tiêu:

• Deploy contract lên Sepolia bằng ví testnet riêng.
• Cập nhật địa chỉ contract và RPC trong environment của backend/frontend.
• Lấy Sepolia ETH cho ví deploy và hai ví demo.
• Kiểm tra toàn bộ luồng trên Sepolia Etherscan.

Đầu ra:

• Demo thành công mint -> list -> buy -> chuyển ownership.
• Có file ghi lại contract address, network chain ID và cách chạy project.

### Phase 8 - Đóng gói báo cáo và cải tiến tùy chọn

Mục tiêu:

• Bổ sung sơ đồ kiến trúc, sơ đồ sequence và database schema.
• Ghi lại các giới hạn: IPFS public, testnet, chưa xử lý bản quyền và chưa audit contract.
• Chụp ảnh màn hình hoặc quay video demo.
• Chỉ sau khi MVP ổn định mới cân nhắc search nâng cao, royalty hoặc Redis.

Tiêu chí hoàn thành cuối cùng:

• Project cài đặt được từ README trên máy mới.
• Contract có test và deployment address rõ ràng.
• Hai ví Sepolia hoàn thành được giao dịch mua bán.
• Không có secret, private key hoặc API key thật trong repository.


