# Hardhat local Web3 template

Template này tạo một blockchain Ethereum ảo chạy hoàn toàn trên máy bằng Hardhat Network. Nó bao gồm contract mẫu `Counter`, unit test, Hardhat Ignition module để deploy, và script xuất ABI + địa chỉ contract cho frontend.

## Yêu cầu

- Node.js 22.13+ (máy hiện tại đang dùng Node 23; npm sẽ hiện một cảnh báo engine từ một dependency test, nhưng template vẫn chạy được)
- MetaMask (tuỳ chọn, nếu muốn ký giao dịch từ trình duyệt)

## Chạy nhanh

Mở **hai terminal** trong thư mục `TESTNET`.

Terminal 1 — khởi động blockchain cục bộ:

```powershell
npm run node
```

Giữ cửa sổ này mở. Hardhat công bố JSON-RPC tại `http://127.0.0.1:8545` và in ra các tài khoản test có sẵn.

Terminal 2 — kiểm thử, compile và deploy:

```powershell
npm test
npm run build
npm run deploy:local
npm run export:frontend
```

Lệnh deploy sẽ tạo dữ liệu trong `ignition/deployments/chain-31337/`. Lệnh export tạo `frontend/Counter.json`, chứa ABI và địa chỉ đã deploy (nếu tìm thấy), để frontend có thể import.

> Mỗi lần dừng rồi chạy lại `npm run node`, blockchain sẽ được reset. Vì thế phải deploy lại contract và chạy `npm run export:frontend`.

## Kết nối MetaMask

Thêm network thủ công với các giá trị sau:

| Trường | Giá trị |
| --- | --- |
| Network name | `Hardhat Local` |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID | `31337` |
| Currency symbol | `ETH` |

Sau đó import **một private key do chính `npm run node` in ra**. Các key này chỉ là tài khoản giả để phát triển cục bộ — không dùng chúng trên mainnet hay bỏ vào git.

## Dùng trong frontend

Cài `viem` hoặc `wagmi` trong project web. Sau khi export, lấy ABI và địa chỉ như sau:

```ts
import counter from "../TESTNET/frontend/Counter.json";

const counterConfig = {
  address: counter.address as `0x${string}`,
  abi: counter.abi,
} as const;
```

Đọc giá trị: gọi `x()`. Ghi giao dịch: gọi `inc()` hoặc `incBy(uint256)`. Hãy yêu cầu ví đang kết nối chuyển sang chain `31337` trước khi ghi.

## Cấu trúc

| Đường dẫn | Mục đích |
| --- | --- |
| `contracts/Counter.sol` | Smart contract Solidity mẫu |
| `test/Counter.ts` | Test TypeScript với Node test runner + Viem |
| `ignition/modules/Counter.ts` | Khai báo deploy có thể lặp lại bằng Ignition |
| `hardhat.config.ts` | Compiler và mạng `localhost` (chain 31337) |
| `scripts/export-frontend.mjs` | Xuất ABI/địa chỉ để frontend dùng |

## Lệnh thường dùng

```powershell
npx hardhat --help
npx hardhat test
npx hardhat node --hostname 127.0.0.1 --port 8545
npx hardhat ignition deploy ignition/modules/Counter.ts --network localhost
```

Template dùng Hardhat 3 (ESM) và toolbox Viem theo bộ khởi tạo chính thức. Khi cần testnet thật, cấu hình `sepolia` đã có sẵn trong `hardhat.config.ts`; chỉ thêm RPC URL và private key bằng Hardhat keystore, không ghi secret vào mã nguồn.
