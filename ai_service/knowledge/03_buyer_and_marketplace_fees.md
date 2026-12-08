# Hướng dẫn mua NFT, phí sàn và đồng bộ giao dịch

## Cách mua NFT trên sàn
1. Mở tab **Khám phá / Đang bán** để xem danh sách tác phẩm đang được niêm yết.
2. Kết nối ví MetaMask của người mua (không được trùng với ví người bán đang niêm yết tác phẩm đó).
3. Bấm **Mua NFT** trên tác phẩm bạn chọn.
4. Nếu ví chưa đăng nhập SIWE, MetaMask sẽ hỏi ký thông điệp đăng nhập trước (miễn phí gas), sau đó bật cửa sổ xác nhận giao dịch `buyItem` kèm số ETH thanh toán.
5. Bấm **Confirm**. Smart contract `ArtMarketplace` sẽ tự động chuyển tiền cho người bán, trích phí sàn và chuyển quyền sở hữu NFT sang ví người mua trong cùng một giao dịch.

## Phí sàn (Marketplace Fee) là bao nhiêu?
Theo cấu hình mặc định trong hợp đồng `ArtMarketplace.sol`:
- **Phí sàn là 2.5%** (`feePercent = 250` trên `10000` basis points, giới hạn tối đa do chủ sàn đặt không vượt quá 10%).
- **97.5%** giá trị giao dịch được chuyển trực tiếp về ví nghệ sĩ/người bán.
- **2.5%** còn lại được chuyển về ví nhận phí nền tảng (`feeRecipient`).
- Nếu người mua gửi dư ETH so với giá niêm yết, smart contract tự động hoàn lại phần tiền thừa cho người mua.

## Kiểm tra số dư và quyền sở hữu sau khi mua
- Ngay sau khi mua thành công, NFT chuyển sang tab **Của tôi** của ví người mua và biến mất khỏi tab **Đang bán**.
- Trên mạng test như Hardhat Local hoặc Sepolia, MetaMask thường hiển thị giá trị quy đổi USD là `$0.00` vì ETH thử nghiệm không có giá trị tiền thật. Bạn có thể xem số lượng **ETH** trực tiếp trên Navbar của web hoặc bấm vào mục **ETH** trong ví MetaMask.
- Nút **Chi tiết** trên mỗi thẻ tác phẩm hiển thị mô tả, đường dẫn metadata (`metadataUri`) và liên kết mở metadata gốc.
