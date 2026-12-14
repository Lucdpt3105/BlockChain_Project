# Art Marketplace Contracts

Hardhat project cho `ArtNFT` (ERC-721) và `ArtMarketplace`.

## Chạy local

Mở hai terminal trong thư mục này.

```powershell
# Terminal 1: blockchain local tại http://127.0.0.1:8545
npm run node
```

```powershell
# Terminal 2: compile, test, deploy và xuất ABI/address sang ứng dụng khác
npm test
npm run deploy:local
npm run export:frontend
```

`export:frontend` cập nhật các file sau để client và backend cùng dùng ABI/address
trên Hardhat chain `31337`:

- `../client/src/contracts/ArtNFT.json`
- `../client/src/contracts/ArtMarketplace.json`
- `../backend/src/contracts/ArtNFT.json`
- `../backend/src/contracts/ArtMarketplace.json`

Hardhat local reset dữ liệu mỗi khi `npm run node` bị dừng. Sau khi khởi động lại
node, hãy deploy và export lại trước khi chạy client/backend.

## MetaMask local network

| Trường | Giá trị |
| --- | --- |
| Network name | Hardhat Local |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID | `31337` |
| Currency symbol | `ETH` |

Chỉ import private key test mà Hardhat node in ra; không dùng key đó ở mạng thật.

## Chuẩn bị Sepolia

Chỉ dùng ví triển khai riêng có Sepolia ETH thử nghiệm. Đặt `SEPOLIA_RPC_URL` và `SEPOLIA_PRIVATE_KEY` trong môi trường của terminal, không commit key. Chạy từ thư mục `smart_contract/`:

```powershell
npm test
npm run build
npm run deploy:sepolia
npm run export:sepolia
```

Lưu lại hai địa chỉ contract, block deploy đầu tiên và transaction hash. Script export chỉ ghi cấu hình khi đã tìm thấy cả hai địa chỉ trong `ignition/deployments/chain-11155111/deployed_addresses.json`. Commit bốn file JSON đã export để bản build frontend/backend dùng cùng ABI, địa chỉ và chain ID.

Trong `backend/.env` hoặc biến môi trường của host, đặt `CHAIN_ID=11155111`, `RPC_URL` đến Sepolia, `DEPLOYMENT_BLOCK` bằng block deploy đầu tiên, `NFT_CONTRACT_ADDRESS` và `MARKETPLACE_CONTRACT_ADDRESS` theo kết quả export. Đặt `STORAGE_MODE=ipfs` và credentials Pinata; không dùng local storage cho NFT công khai. Trước khi mở web cho người khác thử, chạy `npm run check:chain` trong `backend/` để kiểm tra RPC, bytecode tồn tại và cấu hình client/backend khớp. Khi vừa deploy từ source hiện tại, chạy thêm `node scripts/check-chain.cjs --strict-bytecode` để so bytecode với artifact vừa compile.

Sau khi host, kiểm tra bằng hai ví Sepolia: đăng nhập, upload ảnh, mở metadata từ IPFS, mint, approve, niêm yết, cập nhật giá, hủy/niêm yết lại, mua và xác minh chủ NFT, tiền người bán, ví nhận phí và lịch sử trong database. Tắt và bật lại backend rồi kiểm tra giao dịch vẫn được đồng bộ. Không dùng `dev:local` hay seed Hardhat cho bản công khai.
