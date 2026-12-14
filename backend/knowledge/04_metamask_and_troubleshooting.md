# Xử lý sự cố MetaMask, Sepolia Faucet và đồng bộ dữ liệu

## Lỗi sai mạng blockchain
- Website hiển thị cảnh báo **"Hãy chuyển sang Hardhat Local để giao dịch"** (hoặc mạng Sepolia khi chạy bản testnet công khai).
- **Cách xử lý:** Bấm nút **Chuyển mạng** ngay trên thông báo cảnh báo để MetaMask tự chuyển sang đúng Chain ID (`31337` cho Hardhat Local với RPC `http://127.0.0.1:8545`, hoặc `11155111` cho Sepolia Testnet).

## Lấy ETH thử nghiệm ở đâu? (Faucet / Local)
- **Khi chạy Hardhat Local (`31337`):** Dùng private key của các tài khoản test do lệnh `npm run node` in ra (mỗi tài khoản có sẵn `10,000 ETH` ảo). Nếu dùng ví mới tạo chưa import key test, MetaMask sẽ báo **Insufficient funds**.
- **Khi chạy Sepolia Testnet (`11155111`):** Nhận Sepolia ETH miễn phí từ các vòi faucet công khai (như Google Cloud Web3 Faucet, Alchemy Sepolia Faucet hoặc PoW Faucet). Không mua bán hay nạp ETH thật.

## Lỗi `4100: The requested account and/or method has not been authorized`
Xảy ra khi bạn đổi sang tài khoản khác trong MetaMask nhưng tài khoản đó chưa được cấp quyền kết nối với trang web, hoặc MetaMask đang bị khóa/treo popup cũ.
- **Cách xử lý:** Mở icon MetaMask trên thanh công cụ trình duyệt, mở khóa ví, kiểm tra mục *Connected accounts* để bấm **Connect** cho tài khoản hiện tại (hoặc tắt bớt các extension ví khác đang xung đột như Phantom, OKX, Coinbase Wallet), sau đó tải lại trang.

## Lỗi `Nonce too high` sau khi khởi động lại Hardhat Local
Mỗi lần tắt và bật lại Hardhat node cục bộ, lịch sử giao dịch trên node bị xóa về 0 trong khi MetaMask vẫn lưu bộ đếm cũ.
- **Cách xử lý:** Vào MetaMask -> **Settings** -> **Advanced** -> **Clear activity tab data** (lệnh này chỉ xóa cache lịch sử local, không làm mất ví).

## Lỗi `ERC721NonexistentToken`
Xảy ra khi database PostgreSQL vẫn còn lưu `tokenId` từ lần chạy Hardhat cũ trước khi node bị reset, khiến backend truy vấn một `tokenId` không tồn tại trên blockchain mới.
- **Cách xử lý:** Khi reset `npm run node` ở local, cần deploy lại contract, xuất lại ABI (`export:frontend`) và reset dữ liệu test trong DB local (`node scripts/local-prisma.cjs db push --force-reset`).

## Nút "Đồng bộ lại" dùng khi nào?
Nếu giao dịch trên MetaMask đã xác nhận thành công nhưng API backend tạm thời bị lỗi hoặc mất mạng trước khi ghi vào PostgreSQL, hệ thống lưu trạng thái chờ vào `localStorage`. Bạn chỉ cần bấm nút **Đồng bộ lại** trên banner lỗi để backend xác minh lại `txHash` mà **không cần gửi lại giao dịch mất thêm gas**.
