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
