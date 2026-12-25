# ArtMarket — Backend

REST API của ArtMarket, dùng **Node.js, Express, TypeScript, PostgreSQL và Prisma**. Backend quản lý tài khoản, tác phẩm, bộ sưu tập, quyền quản trị, lưu trữ ảnh và đồng bộ dữ liệu NFT với blockchain. Giao dịch được ví ký trên chain; sửa database không thay thế giao dịch blockchain.

## RPC và hạn mức Infura

Backend mặc định đồng bộ blockchain theo yêu cầu. Sau khi ví xác nhận giao dịch trong app, frontend gửi transaction hash để backend xác minh receipt và cập nhật database. Nếu đồng bộ lỗi, nút **Đồng bộ lại** gửi lại cùng hash. Với mạng từ xa, danh sách tác phẩm đọc database. Khi chạy Hardhat local, danh sách vẫn kiểm tra NFT để xử lý trường hợp reset chain.

Với NFT đã liên kết với tác phẩm, người gửi giao dịch ngoài app có thể đồng bộ bằng hash qua `POST /api/artworks/:id/sync` với tài khoản liên kết cùng ví. Để tự theo dõi các sự kiện mới từ ví bên ngoài, đặt `BLOCKCHAIN_LISTENER_ENABLED=true` và khởi động lại. Listener tùy chọn dùng hai bộ lọc HTTP (marketplace và NFT Transfer), polling mặc định 60 giây với RPC từ xa và 15 giây với loopback. Có thể chỉnh bằng `RPC_POLLING_INTERVAL_MS` (1000–300000 ms). Bật listener chỉ theo dõi sự kiện kể từ lúc khởi động.

Trang chi tiết trả dữ liệu tác phẩm và lịch sử database trước, không chờ RPC. Lịch sử blockchain được bổ sung từ cache và đọc nền, ưu tiên block mới nhất; tối đa hai khoảng block mỗi lượt và hai tác phẩm đồng thời, dùng hai truy vấn log mỗi khoảng. Các lượt sau tiếp tục từ cursor, không quét lại toàn bộ. `historyStatus` phân biệt `loading`, `partial`, `ready`, `unavailable`; giao diện thử cập nhật tối đa sáu lượt, cách nhau 5 giây sau mỗi phản hồi, và cho phép tải thêm. Cache giữ tối đa 100 tác phẩm, 1000 sự kiện mỗi tác phẩm; hoàn tất thì chờ 30 giây mới kiểm tra block mới, RPC lỗi cũng nghỉ 30 giây. Trạng thái chưa đầy đủ được hiển thị rõ.

Đặt `DEPLOYMENT_BLOCK` đúng block triển khai để tránh đọc ngược về genesis. Các cursor/cache hiện giữ trong bộ nhớ và mất khi tiến trình khởi động lại. Khi kiểm tra usage, xem thống kê theo API key, network và RPC method trên dashboard Infura; đặc biệt `eth_getFilterChanges`, `eth_blockNumber`, `eth_chainId` và `eth_getLogs`. Nhiều instance backend dùng chung key sẽ cộng dồn usage. Thay đổi cấu hình/mã local chỉ có hiệu lực trên Fly sau khi triển khai lại. `npm run test:artwork-detail` kiểm tra trang chi tiết vẫn trả dữ liệu khi RPC treo và lịch sử nền tiếp tục đúng khoảng block.

### RPC dự phòng

Đồng bộ sau mint/mua bán/chuyển NFT sử dụng receipt đã xác minh của chính giao dịch đó, sau đó đọc chủ sở hữu và niêm yết tại block hiện tại. Listener cũng lấy receipt theo transaction hash của sự kiện. Các luồng này không quét lại toàn bộ `ItemSold`, nên lịch sử log đã bị node xóa không chặn việc đồng bộ một giao dịch mới còn lấy được receipt. Retry upsert theo hash nên không nhân đôi giao dịch; các receipt khác nhau của cùng NFT vẫn được xử lý riêng. Receipt này không đánh dấu lịch sử cũ là đã được backfill đầy đủ. Việc replay lịch sử riêng (ví dụ seed local) vẫn cần RPC có đủ dữ liệu.

Lỗi `4444: pruned history unavailable` được chuyển sang endpoint tiếp theo mà giữ nguyên khoảng block; chia nhỏ khoảng không khôi phục dữ liệu đã bị xóa. Node thiếu lịch sử cũ vẫn được sử dụng cho dữ liệu hiện tại. Nếu tất cả endpoint đều thiếu dữ liệu được yêu cầu, lỗi vẫn được trả về, không coi đó là lịch sử rỗng hoặc giao dịch thất bại trên chain.

`RPC_URL` là endpoint chính. `RPC_FALLBACK_URLS` nhận các URL HTTP(S) dự phòng, phân cách bằng dấu phẩy, bắt buộc cùng `CHAIN_ID`. Fly cấu hình PublicNode Sepolia (`https://ethereum-sepolia-rpc.publicnode.com`) làm dự phòng. Local Hardhat để danh sách trống. Provider kiểm tra chain ID trước khi sử dụng từng endpoint; khi endpoint lỗi quota/HTTP 402, 429, lỗi máy chủ hoặc mất kết nối, chuyển sang endpoint kế tiếp. Endpoint hết quota được nghỉ một giờ trước khi thử lại, lỗi tạm thời nghỉ 30 giây. Nếu tất cả đều lỗi, API vẫn báo lỗi; fallback không bảo đảm RPC công cộng luôn sẵn sàng. Không ghi URL chứa API key vào log cảnh báo.

Khi có fallback, listener dùng `eth_getLogs` thay cho filter ID riêng trên từng nhà cung cấp, để đổi endpoint không mang nhầm filter ID. `RPC_LOG_BLOCK_RANGE` mặc định 5000 (1..50000): lịch sử dài hơn được đọc nhiều lượt liên tiếp. Nếu một endpoint từ chối khoảng block hoặc số lượng kết quả, tự chia nhỏ và ghi nhớ kích thước nhỏ hơn cho endpoint đó trong tiến trình hiện tại. Giới hạn block không phải giới hạn tổng lịch sử có thể đọc. Vẫn cần đặt `DEPLOYMENT_BLOCK` đúng để tránh rất nhiều truy vấn không cần thiết.

PublicNode là RPC miễn phí dùng chung, có giới hạn lưu lượng và không cam kết uptime: [tài liệu nhà cung cấp](https://ethereum.publicnode.com/?sepolia=). Fallback này áp dụng cho backend. Các giao dịch trên trình duyệt vẫn do MetaMask ký và gửi qua RPC được cấu hình trong ví; nếu ví cũng đang dùng Infura đã hết quota thì cần đổi RPC Sepolia trong MetaMask sang endpoint còn hoạt động. Không thay đổi chain ID hoặc địa chỉ contract khi đổi RPC.

Chạy `npm run test:rpc` trong thư mục `backend` để build và kiểm tra fallback, chia khoảng log, listener và xác minh receipt bằng các RPC giả lập trên máy; các kiểm thử này không gửi giao dịch hay dùng quota Infura.

## 1. Chọn cách chạy

| Chế độ | Lệnh | Cổng mặc định | Đặc điểm |
| --- | --- | --- | --- |
| Local của dự án | `npm run dev:local` | `4002` | Dùng Docker PostgreSQL đã định sẵn, Hardhat, lưu ảnh local; chạy mã đã build trong `dist`. |
| Phát triển theo `.env` | `npm run dev` | `4000` | `tsx watch src/server.ts`; cần tự cấu hình database, RPC, secret và các biến liên quan. |
| Bản build | `npm run start` | Theo `PORT`, mặc định `4000` | Chạy `dist/server.js`; cần build trước và cấu hình môi trường đúng. |

**Nếu mới làm quen, dùng chế độ local ở mục 3.** Không dùng runner local để triển khai công khai.

## 2. Chuẩn bị

- Node.js và npm; nên dùng **Node.js 22.13+ thuộc nhánh 22 LTS** hoặc một bản LTS chẵn mới hơn nếu chạy cả Hardhat 3. Tránh dùng nhánh Node lẻ như 23 để giảm lỗi tương thích.
- Docker Desktop đã mở và Docker Engine đã sẵn sàng.
- Thư mục `smart_contract` để chạy chain/deploy, và `client` để thao tác qua web.
- PowerShell trên Windows. Mỗi dịch vụ chạy lâu dài cần một terminal riêng.

Kiểm tra:

```powershell
node --version
npm --version
docker --version
docker info
```

`docker --version` chỉ xác nhận chương trình đã cài; `docker info` giúp kiểm tra Engine có hoạt động. Nếu không nhận diện lệnh, cài chương trình tương ứng rồi mở terminal mới. Không chạy lệnh xóa volume để sửa lỗi kết nối.

## 3. Chạy local lần đầu

Các bước bắt đầu ở **thư mục gốc dự án**. `Ctrl+C` chỉ dừng dịch vụ của terminal đang chọn.

### Bước A — PostgreSQL

```powershell
docker compose up -d postgres_db
docker compose ps
```

Mong đợi service `postgres_db` đang chạy. Dự án dùng container `art_marketplace_postgres`, cổng máy **5433** chuyển vào cổng PostgreSQL **5432** trong container, database `art_marketplace`. Volume `postgres_data` giữ dữ liệu.

### Bước B — Hardhat và contract

Trong terminal mới, từ thư mục gốc:

```powershell
cd smart_contract
npm install --package-lock=false
npm run node -- --hostname 127.0.0.1
```

Giữ terminal mở. RPC là `http://127.0.0.1:8545`, chain ID `31337`.

Trong terminal khác, cũng từ thư mục gốc:

```powershell
cd smart_contract
npm run deploy:local
npm run export:frontend
```

Export cập nhật cấu hình contract cho client/backend. Nếu deployment cũ xung đột sau khi reset chain, xem log và [README smart contract](../smart_contract/README.md); không đoán địa chỉ hoặc tự xóa lịch sử triển khai.

### Bước C — Cài backend và chuẩn bị database

Trong terminal mới, từ thư mục gốc:

```powershell
cd backend
npm install --package-lock=false
```

Dự án hiện bỏ theo dõi lockfile trong `.gitignore`; lệnh trên giữ cách cài của README gốc.

Chỉ khi **chưa có `.env`**, tạo bản sao:

```powershell
Copy-Item .env.example .env
```

Không ghi đè `.env` đang dùng. Sau đó:

```powershell
node scripts/local-prisma.cjs db push
npm run prisma:generate
npm run build
npm run dev:local
```

- `db push` áp dụng schema Prisma vào database local; đây là thao tác thay đổi database. Nếu Prisma cảnh báo mất dữ liệu, **dừng và sao lưu/đối chiếu trước**, không tự thêm `--accept-data-loss` hoặc reset.
- `local-prisma.cjs` lấy thông tin kết nối từ container Docker trong bộ nhớ, không cần chép mật khẩu vào terminal.
- `build` tạo `dist` và sao chép cấu hình contract.
- `dev:local` chạy **bản build**, không tự theo dõi thay đổi TypeScript. Sau khi sửa backend hoặc export contract mới, dừng backend, build lại rồi chạy lại.

Nếu Windows báo khóa Prisma engine khi generate, dừng backend trước rồi chạy lại bước generate/build. Khi cập nhật database của bản cũ, có thể dùng `node scripts/local-prisma.cjs db push --skip-generate` rồi generate riêng sau khi đã dừng tiến trình giữ engine.

### Bước D — Kiểm tra và mở giao diện

Mở **http://127.0.0.1:4002/health**. Mong đợi JSON có `status: "ok"` và tên dịch vụ. Endpoint này chỉ xác nhận Express trả lời, **không kiểm tra đầy đủ database, chain hoặc AI**.

Chạy client theo [README client](../client/README.md). Mặc định Next.js dùng `BACKEND_API_URL=http://127.0.0.1:4002`.

## 4. Những lần chạy sau

1. Mở Docker Desktop, chạy `docker compose up -d postgres_db` tại thư mục gốc.
2. Bật Hardhat. Nếu chain đã được khởi động lại, kiểm tra/deploy/export lại contract trước khi giao dịch.
3. Trong `backend`, build lại nếu mã/contract thay đổi rồi chạy `npm run dev:local`.
4. Chạy client và đăng nhập.

Dừng backend/client/Hardhat bằng `Ctrl+C` trong đúng terminal. Dừng PostgreSQL bằng `docker compose stop postgres_db` tại thư mục gốc. **Không dùng `docker compose down -v` nếu muốn giữ database.** Restart Hardhat có thể mất trạng thái chain, trong khi PostgreSQL vẫn giữ bản ghi cũ.

## 5. Cấu hình môi trường

Dùng `backend/.env.example` làm danh sách biến; không commit `.env` và không chia sẻ credentials.

| Nhóm | Biến / ý nghĩa |
| --- | --- |
| HTTP | `PORT`, `CLIENT_URL` (origin đầy đủ của client), `PUBLIC_API_URL` (địa chỉ công khai dùng tạo URL tài nguyên). |
| Database | `DATABASE_URL` cho Prisma khi chạy chế độ thường. Runner local lấy từ container, ghi đè giá trị này. |
| Xác thực | `JWT_SECRET`: đặt giá trị ngẫu nhiên riêng; production yêu cầu ít nhất 32 ký tự. Không dùng giá trị mẫu để triển khai. |
| Chain | `RPC_URL`, `CHAIN_ID`, `DEPLOYMENT_BLOCK`; `NFT_CONTRACT_ADDRESS`, `MARKETPLACE_CONTRACT_ADDRESS` để trống thì dùng JSON đã export. |
| Lưu trữ | `STORAGE_MODE=local` cho demo; cấu hình Pinata qua `PINATA_API_KEY`, `PINATA_SECRET_API_KEY` khi dùng lưu trữ IPFS theo mã dự án. |
| AI | `AI_BOT_URL`, `AI_BOT_SHARED_SECRET`; secret phải khớp AI service. |
| Firebase Admin | `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`. |
| Dữ liệu mẫu | `SEED_*` điều chỉnh lượng dữ liệu; xem `.env.example`. |

`dev:local` cố định RPC `8545`, chain `31337`, lưu trữ local, API mặc định `4002`, client mặc định `http://127.0.0.1:3000`, và dùng địa chỉ từ contract JSON thay vì override. Có thể đổi `LOCAL_API_PORT`/`LOCAL_CLIENT_URL` cho phiên local; cần sửa cấu hình client tương ứng. Đổi riêng `PORT` trong `.env` không đổi cổng runner local.

Để chạy với database/RPC riêng, cấu hình `.env` rồi dùng `npm run dev` hoặc `npm run build` + `npm run start`. Các lệnh Prisma thông thường dùng `DATABASE_URL` trong `.env`; wrapper `local-prisma.cjs` chỉ dành cho Docker local của dự án. Không dùng `db push` như quy trình migration production; cần xem xét migration, sao lưu và môi trường đích trước.

## 6. Firebase và AI (tùy chọn)

### Firebase cho tài khoản email

1. Bật Email/Password, Email link, Google và Facebook; cấu hình ứng dụng Web, Authorized domains và Action URL `/verify-email` theo README client.
2. Lấy thông tin service account của **cùng dự án** và cấu hình riêng ba biến Firebase Admin ở backend.
3. Giữ private key ở backend; khi lưu trong `.env`, giữ đúng định dạng và ký tự xuống dòng mà mã cấu hình yêu cầu. Không đưa JSON service account vào `client/public` hoặc biến `NEXT_PUBLIC_*`.
4. Khởi động lại backend/client, thử đăng ký, xác thực email rồi đăng nhập.

Đặt `DISCORD_CLIENT_ID` và `DISCORD_CLIENT_SECRET` để bật Discord OAuth2; redirect URI là `${CLIENT_URL}/auth/discord/callback`. Secret chỉ ở backend. Chạy `npm run prisma:generate` và `npx prisma migrate deploy` trước khi khởi động để tạo bảng `FirebaseIdentity` lưu các danh tính liên kết cùng tài khoản. Migration chỉ thêm bảng, không đổi dữ liệu người dùng hiện có.

Tài khoản mới bằng ví/mạng xã hội nhận ticket xác thực 30 phút, chưa nhận JWT/refresh token. Firebase Email Link chứng minh quyền sở hữu email trước khi `/api/auth/email/complete` gắn danh tính/ví và đánh dấu email đã xác thực trong một transaction. Endpoint này không cấp phiên đăng nhập. Nếu email đã có tài khoản, dùng lại ID và giữ mật khẩu cũ; provider tự khai email đã xác thực không đủ để gộp hai hồ sơ. Không có Firebase đúng cấu hình thì luồng tạo tài khoản ví mới cũng chưa sẵn sàng.

### AI chat

Luồng: client → `POST /api/assistant/chat` → dịch vụ Python → truy xuất tài liệu/model local → câu trả lời và nguồn.

Đặt `AI_BOT_URL` tới **dịch vụ Python**, mặc định `http://127.0.0.1:8000`, không phải trực tiếp cổng model. Đặt `AI_BOT_SHARED_SECRET` giống phía Python. Xem [README AI](../ai_service/README.md) để tự chạy model, tạo chỉ mục và bật service.

API chat nhận `{ "message": "Cách mint NFT?" }`, giới hạn 1–1200 ký tự, có giới hạn 12 yêu cầu/phút và timeout gọi AI 30 giây. Nếu chưa cấu hình hoặc dịch vụ lỗi, trả 503; marketplace không cần dừng theo AI. Không tự coi Ollama cổng 11434 tương đương llama-server cổng 8080: cần khớp cấu hình/giao thức của AI service.

## 7. API và cấu trúc mã

| Nhóm | Endpoint tiêu biểu |
| --- | --- |
| Sức khỏe | `GET /health` |
| Xác thực ví | `GET /api/auth/nonce`, `POST /api/auth/verify` |
| Phiên / liên kết | `POST /api/auth/refresh`, `/logout`, `/link/nonce`, `/link/verify` |
| Email | `POST /api/auth/firebase/exchange`, `/firebase/link`; `/legacy/login` dành cho luồng cũ |
| Tác phẩm | `GET /api/artworks`, `GET /api/artworks/:id`, `POST /api/artworks/upload`, `POST /api/artworks/:id/confirm-mint`, `POST /api/artworks/:id/sync` |
| Hồ sơ | `GET /api/users/:walletAddress`, `PUT /api/users/profile` |
| Bộ sưu tập | `/api/collections` và `/api/collections/:id`; thao tác thành viên qua `/api/collections/:id/artworks` |
| Quản trị | `/api/admin/*`, yêu cầu đăng nhập và quyền `ADMIN` |
| AI | `POST /api/assistant/chat` |

Các API được bảo vệ nhận `Authorization: Bearer <access-token>`. Không có đăng nhập ví không chữ ký `/api/auth/dev-login`. Client Next.js quản lý refresh token trong cookie HttpOnly thông qua Server Actions; không ghi token vào README hay log chia sẻ.

- `src/server.ts`: khởi động Express, middleware, route và listener.
- `src/modules/`: auth, artworks, users, collections, admin, assistant.
- `src/common/`: middleware và tiện ích dùng chung.
- `src/listeners/`: nhận sự kiện blockchain.
- `src/contracts/`: ABI/địa chỉ đã export; `prisma/schema.prisma`: mô hình dữ liệu.
- `scripts/`: runner local, seed, cấp quyền và kiểm thử; `uploads/`: ảnh/metadata local.

Luồng NFT: xác thực → upload/metadata → ví mint → xác nhận receipt → approve/niêm yết → mua/hủy → đồng bộ trạng thái. Ảnh upload chưa đồng nghĩa NFT đã mint. Local storage không phải IPFS công khai.

## 8. Quyền quản trị, dữ liệu mẫu và kiểm thử

### Cấp quyền quản trị

Sau khi tài khoản của bạn đã đăng ký, chạy trong `backend`:

```powershell
npm run admin:grant -- --local --email "email-cua-ban@example.com"
```

Hoặc chọn tài khoản ví qua `--wallet "0xDiaChiViCuaBan"` thay cho `--email`. Đây là thao tác **thay đổi quyền tài khoản**: chỉ cấp cho đúng tài khoản được phép. Đăng nhập lại rồi mở `/admin`. Không có mật khẩu admin mặc định. Xem [hướng dẫn quản trị](../Myself/ADMIN-CRUD.md).

### Các lệnh tham khảo

| Lệnh trong `backend` | Mục đích / lưu ý |
| --- | --- |
| `npm run build` | Kiểm tra TypeScript, tạo bản build và chép contract; không chứng minh giao dịch hoạt động. |
| `npm run seed:local` | Tạo dữ liệu demo và giao dịch local; thay đổi database/chain, không chạy trên dữ liệu quan trọng. |
| `npm run seed:status` | Kiểm tra trạng thái seed và đối chiếu chain local. |
| `npm run test:integration` | Gọi API đang chạy mặc định cổng 4002 và RPC 8545; ký bằng tài khoản Hardhat, upload/mint/mua bán thật trên chain local và giữ dữ liệu thử. |
| `npm run test:admin` | Build rồi chạy bộ kiểm thử admin; đọc cấu hình script và chỉ chạy với dữ liệu thử. |

Kiểm thử không tự đồng nghĩa đã xác nhận thao tác popup MetaMask. Đây là mô tả lệnh, **không phải kết quả chạy kiểm thử trong lần viết tài liệu này**.

## 9. Lỗi thường gặp

| Lỗi / triệu chứng | Cách kiểm tra |
| --- | --- |
| `docker` không được nhận diện / không kết nối Engine | Cài/mở Docker Desktop, đợi Engine sẵn sàng rồi kiểm tra `docker info`. |
| Không tìm thấy `art_marketplace_postgres` | Chạy Compose từ thư mục gốc; runner local phụ thuộc đúng tên container và cổng 5433. |
| Prisma không kết nối được database | Kiểm tra `docker compose ps`; phân biệt cổng host 5433 với cổng container 5432. Với runner local, kiểm tra container thay vì sửa mật khẩu đoán mò. |
| Bảng/cột không tồn tại | Dừng backend, đối chiếu schema, chạy bước áp dụng schema local và generate/build; không reset database để bỏ qua lỗi. |
| `Cannot find module ... dist/server.js` | Chạy `npm run build` trước `dev:local` hoặc `start`. |
| `EADDRINUSE` | Cổng đang có tiến trình; dừng đúng terminal cũ hoặc cấu hình cổng khác đồng bộ với client. |
| CORS / chữ ký đăng nhập không hợp lệ | Dùng cùng hostname/cổng client đã cấu hình, tránh lẫn `localhost` với `127.0.0.1`; khởi động lại sau khi sửa biến. |
| Không kết nối RPC / contract không có code | Bật Hardhat, deploy/export contract đúng chain, build lại backend rồi khởi động lại. |
| NFT cũ không khớp sau khi restart chain | PostgreSQL có thể vẫn giữ lịch sử của chain trước; kiểm tra chain/địa chỉ trước, không xóa dữ liệu hoặc mint lặp vội. |
| 401 / 403 | 401: đăng nhập lại/kiểm tra phiên; 403: kiểm tra quyền hoặc chủ sở hữu. Không bỏ middleware để vượt lỗi. |
| 413 khi upload | Giới hạn file ở server là 25 MB; dùng ảnh nhỏ hơn và định dạng hợp lệ. |
| 429 | Đã chạm giới hạn yêu cầu; chờ rồi thử lại, không lặp liên tục. |
| Chat 503 | Kiểm tra URL Python, shared secret, chỉ mục và model theo README AI. |

## 10. Trước khi đưa lên internet

Không public bản local như cấu hình production. Cần HTTPS, secret riêng, database được sao lưu/migration có kiểm soát, RPC và contract đúng mạng đích, cấu hình CORS/Firebase theo domain, lưu trữ ảnh bền vững, giám sát và kiểm thử quyền truy cập. Không công khai PostgreSQL, khóa Hardhat, Firebase private key hoặc cổng nội bộ AI. Xem [README toàn dự án](../README.md) để biết các thành phần liên quan.
