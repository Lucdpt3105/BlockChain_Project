Đúng, hiện repo **chưa có RPC, ví deploy hay contract trên Sepolia**. Bạn không cần đăng ký “tài khoản Sepolia”: Sepolia là mạng thử nghiệm công khai; mình cần chuẩn bị 3 thứ sau. [Ethereum khuyến nghị Sepolia cho việc thử ứng dụng](https://ethereum.org/developers/docs/networks/).

| Thứ cần có | Hiểu đơn giản |
| --- | --- |
| **Ví deploy** | Ví ký giao dịch đưa contract lên Sepolia. Tạo ví MetaMask riêng, chỉ dùng cho testnet; đừng dùng ví giữ tài sản thật. |
| **Sepolia RPC URL** | Địa chỉ để Hardhat và backend kết nối mạng. Có thể tạo endpoint Ethereum Sepolia từ [Alchemy](https://www.alchemy.com/rpc/ethereum-sepolia). |
| **Sepolia ETH** | ETH thử nghiệm để trả gas khi deploy và giao dịch; không phải ETH thật. Lấy từ [danh sách faucet trên ethereum.org](https://ethereum.org/developers/docs/networks/#sepolia). |

**Làm theo thứ tự này:**

1. Trong MetaMask, bật **Show test networks**, chọn **Sepolia**, tạo ví deploy riêng và chép **địa chỉ công khai `0x…`**. Tạo thêm một ví khác để thử vai người mua. [Hướng dẫn MetaMask](https://support.metamask.io/tl/configure/networks/how-to-view-testnets-in-metamask).
2. Tạo một app/endpoint **Ethereum Sepolia** ở Alchemy và lấy HTTPS RPC URL. Chain ID phải là **`11155111`**. [Thông số mạng](https://www.alchemy.com/docs/choosing-a-web3-network).
3. Xin Sepolia ETH cho ví deploy qua faucet. Nếu [faucet Alchemy](https://www.alchemy.com/faucets/ethereum-sepolia) từ chối do điều kiện ví, chọn faucet khác trong danh sách của ethereum.org; không cần mua ETH thật để làm bước này.
4. Khi đã có RPC và ETH, mở terminal ở `smart_contract/` và nhập hai giá trị vào **Hardhat keystore** bằng lời nhắc tương tác:
   ```powershell
   npx hardhat keystore set SEPOLIA_RPC_URL
   npx hardhat keystore set SEPOLIA_PRIVATE_KEY
   ```
   Sau đó mới chạy `npm run deploy:sepolia` và `npm run export:sepolia`. Cấu hình dự án đang đọc đúng hai tên này; Hardhat có keystore mã hóa để lưu chúng. [Cấu hình Hardhat](https://hardhat.org/docs/reference/configuration), [hướng dẫn Ignition](https://hardhat.org/docs/guides/deployment/using-ignition).

**Đừng gửi private key, seed phrase, URL RPC có API key, hoặc nội dung `.env` vào chat.** Khi bạn làm xong ba bước đầu, chỉ cần cho mình biết **đã có RPC, địa chỉ ví công khai và ví đã nhận Sepolia ETH hay chưa**; mình sẽ hướng dẫn kiểm tra rồi đi tiếp từng lệnh deploy.