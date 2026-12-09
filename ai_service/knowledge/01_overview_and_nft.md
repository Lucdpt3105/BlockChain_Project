# Tổng quan Krypt ArtMarket và NFT (ERC-721)

## NFT là gì?
NFT (Non-Fungible Token) là token không thể thay thế trên blockchain, đóng vai trò như giấy chứng nhận quyền sở hữu duy nhất cho một tài sản số như tranh vẽ hoặc ảnh nghệ thuật. Trong dự án Krypt ArtMarket, mỗi tác phẩm sau khi đúc (mint) sẽ trở thành một token chuẩn **ERC-721** (`ArtNFT`) gắn với đường dẫn metadata riêng (`tokenURI`) chứa tên, mô tả và hình ảnh gốc.

## Kiến trúc hệ thống (Hybrid Web2.5 / Web3)
Krypt ArtMarket kết hợp tốc độ hiển thị của Web2 với tính minh bạch của Web3:
- **Frontend (`client/`):** React + Vite kết nối trực tiếp với ví MetaMask và gửi yêu cầu tới Backend API.
- **Backend (`backend/`):** Express.js + Prisma ORM + PostgreSQL dùng để lưu danh sách tác phẩm, xử lý ảnh bằng thư viện Sharp (tạo bản preview WebP nhẹ có watermark) và đối soát sự kiện từ blockchain (`chainSync`).
- **Lưu trữ phi tập trung (IPFS):** Dùng tài khoản miễn phí Pinata IPFS để lưu ảnh gốc và metadata JSON khi chạy public, hoặc lưu cục bộ (`STORAGE_MODE=local`) khi phát triển trên máy.
- **Smart Contract (`smart_contract/`):** Gồm hai hợp đồng Solidity chuẩn OpenZeppelin:
  - `ArtNFT.sol`: Đúc NFT mới (`mintArtwork`) và lưu `tokenURI`.
  - `ArtMarketplace.sol`: Quản lý niêm yết (`listItem`), hủy niêm yết (`cancelListing`), cập nhật giá (`updateListingPrice`) và mua bán (`buyItem`).

## Dự án dùng tiền thật hay tiền thử nghiệm?
Dự án phục vụ mục đích học tập và hoàn toàn **không dùng ETH thật**. Hệ thống chỉ chạy trên mạng cục bộ **Hardhat Local (Chain ID 31337)** hoặc mạng thử nghiệm công khai **Ethereum Sepolia Testnet (Chain ID 11155111)**. Đồng ETH dùng trên hệ thống chỉ là ETH thử nghiệm lấy miễn phí từ Hardhat hoặc Sepolia Faucet, không có giá trị quy đổi ra tiền thật.
