# Vercel client + Fly.io backend + Groq

Điểm bắt đầu và script triển khai: [`deploy/README.md`](deploy/README.md). API Fly dùng 512 MB ở `iad`, NSFW MobileNetV2 chạy riêng trên Railway Free; xem [dự toán dưới 5 USD/tháng](deploy/BUDGET.md).

## Kiến trúc và luồng cập nhật

- Vercel chạy Next.js. Fly.io chạy Express và Python pHash; [Railway Free](deploy/railway-nsfw/README.md) chạy NSFWJS riêng.
- PostgreSQL dùng dịch vụ cloud riêng; không dùng database localhost.
- Pinata lưu ảnh/metadata; Fly Volume lưu hồ sơ và bằng chứng kiểm duyệt.
- Chat dùng Groq trực tiếp khi `AI_BOT_URL`/`AI_BOT_SHARED_SECRET` không được đặt. Không cần deploy `ai_service`.
- PR chạy CI. Push/merge `master` chạy CI rồi deploy phần thay đổi. Nếu cả FE/BE đổi, backend deploy trước frontend. `workflow_dispatch` trên master deploy cả hai.
- Workflow chưa có project/app variables sẽ bỏ qua CD. Build/test vẫn chạy. Không tự tạo tài nguyên trả phí.
- `client/vercel.json` tắt deploy tự động qua Git để tránh chạy song song và bỏ qua CI. Workflow dùng Vercel CLI để deploy sau kiểm thử.

## 1. Database mới

Nếu bắt đầu từ đầu, có thể tạo PostgreSQL trên [Neon Console](https://console.neon.tech): đăng nhập GitHub → tạo project `artmarket` → chọn PostgreSQL 16 và region gần Ashburn (`iad`) nếu có → mở **Connect** → tắt **Connection pooling** và sao chép connection string. Giữ tham số TLS do dashboard cung cấp. Lưu riêng để đặt `DATABASE_URL` trên Fly; không thay database local và không gửi URL chứa mật khẩu vào chat.

Cấu hình hiện tại dùng một kết nối trực tiếp cho cả Prisma Client và migration trên một backend instance. Nếu sau này dùng pooled URL cho runtime, cần bổ sung direct URL riêng cho migration.

Khi chuyển từ Neon pooled sang direct: cập nhật secret `DATABASE_URL` trên Fly bằng connection string từ **Connect → tắt Connection pooling**, hostname không chứa `-pooler`. Giữ nguyên database, role và tham số TLS; bỏ `pgbouncer=true` nếu có. Thêm `connection_limit=5&connect_timeout=30` vào query string để giới hạn connection mỗi Prisma Client và cho phép chờ kết nối lâu hơn khi compute khởi động. Không cần `DIRECT_URL`: API, seed và `prisma migrate deploy` đều dùng `DATABASE_URL`. Sau khi đổi secret, deploy lại backend. Không chạy nhiều deploy/migration đồng thời; direct connection vẫn có thể chờ advisory lock nếu một migration khác đang giữ lock.

Lần deploy đầu `prisma migrate deploy` sẽ tạo đầy đủ bảng, không seed dữ liệu demo. Workflow kiểm tra lịch sử migration trên PostgreSQL rỗng và so khớp với schema hiện tại.

**Database local từng chạy `db push` không được áp dụng quy trình khởi tạo này trực tiếp.** Nếu chuyển dữ liệu cũ lên cloud, cần backup, kiểm tra schema và baseline migration riêng. Không dùng `migrate reset` hoặc đánh dấu migration applied hàng loạt khi chưa đối chiếu.

## 2. Tạo app Fly

Đăng nhập Fly CLI rồi chạy trong `backend` (thay `YOUR-APP` bằng tên app bạn chọn):

```powershell
fly auth login
fly apps create YOUR-APP
fly volumes create artmarket_data --region iad --size 1 --app YOUR-APP
```

File `backend/fly.toml` cấu hình Ashburn (`iad`), 1 shared CPU, 512 MB RAM, một volume 1 GB. Model MobileNetV2 chạy trên Railway, Fly gọi remote với một lượt kiểm duyệt đồng thời và timeout 60 giây. Machine luôn chạy để duy trì blockchain listener. Giữ 512 MB làm cấu hình khởi đầu; chỉ cân nhắc 256 MB sau khi đo toàn backend với upload/pHash thực tế. Đổi region trên app cũ không tự chuyển volume: phải backup và lập kế hoạch chuyển dữ liệu trước.

Chỉ dùng **một Machine** với volume này. Volume không tự đồng bộ giữa nhiều Machine. Khi cần scale phải chuyển bằng chứng sang object storage và xem lại worker/listener.

Đặt secrets trong Fly dashboard hoặc qua `fly secrets import --app YOUR-APP` từ nguồn riêng tư; không commit file secrets:

| Biến | Giá trị |
|---|---|
| `DATABASE_URL` | PostgreSQL direct; Neon hostname không có `-pooler`, thêm `connection_limit=5&connect_timeout=30`, giữ tham số TLS |
| `JWT_SECRET` | Chuỗi ngẫu nhiên ít nhất 32 ký tự |
| `CLIENT_URL` | `https://YOUR-CLIENT.vercel.app`, không có slash cuối |
| `PUBLIC_API_URL` | `https://YOUR-APP.fly.dev` |
| `RPC_URL` | Ethereum Sepolia RPC có hỗ trợ `eth_getLogs` trong khoảng ít nhất 2.000 block mỗi request; kiểm tra giới hạn của gói đang sử dụng |
| `NFT_CONTRACT_ADDRESS` | `0xf2B84ebb8F5764fB1eB7Dbc52B83354b8437780E` |
| `MARKETPLACE_CONTRACT_ADDRESS` | `0x9E825Bf1BaeB55Bc4de15e3ee9B2B8a1d6F39458` |
| `DEPLOYMENT_BLOCK` | `12337461` |

Backend xếp hàng RPC theo từng process, tắt JSON-RPC batch, giãn request ít nhất 350 ms và retry tối đa 4 lần với thời gian chờ tăng dần khi gặp giới hạn throughput. Listener kiểm tra block mỗi 15 giây. Các yêu cầu đồng bộ cùng artwork đang chạy dùng chung một tác vụ; sau lần thành công, các lần tiếp theo chỉ quét từ mốc đã đồng bộ (lặp lại 12 block). Mốc được giữ trong RAM và được dựng lại từ `DEPLOYMENT_BLOCK` sau khi restart. Cần đặt block triển khai chính xác để tránh quét lịch sử từ block 0. Nhiều backend replica vẫn chia sẻ quota của cùng API key. Nếu giao dịch đã xác nhận, chỉ bấm **Đồng bộ lại**, không gửi giao dịch mới; retry không khắc phục được quota theo ngày đã hết.
| `PINATA_API_KEY`, `PINATA_SECRET_API_KEY` | Credentials Pinata |
| `GROQ_API_KEY` | Key Groq, chỉ lưu backend |
| `GROQ_MODEL` | Model đang dùng thành công ở local |
| `MODERATION_SERVICE_URL` | `https://YOUR-NSFW.up.railway.app/classify` |
| `MODERATION_SHARED_SECRET` | Cùng secret ngẫu nhiên ít nhất 32 ký tự ở Railway |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase Admin credentials |

Không đặt `AI_BOT_URL`/`AI_BOT_SHARED_SECRET` trên Fly lúc này. Nếu từng đặt, xóa chúng để tránh chờ gọi AI local. `CHAIN_ID=11155111` và `STORAGE_MODE=pinata` đã có trong fly.toml.

Deploy Railway trước theo [hướng dẫn NSFW](deploy/railway-nsfw/README.md). Fly được cấu hình `MODERATION_PROVIDER=remote`: thiếu URL/secret thì không khởi động; remote lỗi thì ảnh không được đăng, không tự chạy model local. `/ready` chỉ kiểm tra database, cần upload thử để xác nhận NSFW.

Deploy thủ công lần đầu nếu cần:

```powershell
fly deploy --remote-only --ha=false --strategy immediate --app YOUR-APP
fly status --app YOUR-APP
fly logs --app YOUR-APP
```

Kiểm tra `https://YOUR-APP.fly.dev/ready` trả `200` (database kết nối được), `/api/assistant/status` báo `provider: groq`. Readiness chưa xác nhận Pinata/RPC/Groq gọi thực tế thành công.

## 3. Tạo project Vercel

Import repo, chọn framework **Next.js**, **Root Directory = client**, Node **24.x**. Project cần quyền đọc mã bên ngoài Root Directory nếu Vercel CLI yêu cầu cấu hình monorepo. Chọn production branch `master`.

Thiết lập Environment Variables cho **Production** trước lần build production:

```dotenv
NEXT_PUBLIC_API_URL=https://YOUR-APP.fly.dev
BACKEND_API_URL=https://YOUR-APP.fly.dev
NEXT_PUBLIC_SITE_URL=https://YOUR-CLIENT.vercel.app
NEXT_PUBLIC_EXPLORER_URL=https://sepolia.etherscan.io
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```

`NEXT_PUBLIC_API_URL` trỏ thẳng Fly để upload ảnh đi trực tiếp tới backend, tránh đưa file 25 MB qua Next/Vercel proxy. `BACKEND_API_URL` phục vụ Server Actions/SSR. Thay URL cần build lại frontend.

Thêm domain frontend vào Firebase Authentication → Authorized domains. Không đưa Groq key, JWT secret, database URL hoặc Firebase private key vào biến `NEXT_PUBLIC_*`.

## 4. Kết nối GitHub Actions

Tạo GitHub Environment tên **production**. Trong repository Settings → Secrets and variables → Actions:

**Variables**:

- `FLY_APP_NAME`: tên Fly app.
- `VERCEL_ORG_ID`: team/account ID của Vercel.
- `VERCEL_PROJECT_ID`: ID project Vercel đã chọn Root Directory `client`.

**Secrets** (repository hoặc Environment production):

- `FLY_API_TOKEN`: deploy token cho đúng app, tạo bằng `fly tokens create deploy --app YOUR-APP`.
- `VERCEL_TOKEN`: Vercel access token có quyền deploy project.

Không gửi các token này vào chat. Điền trực tiếp trong dashboard. Khi đủ cấu hình, mở Actions → **Verify and deploy** → Run workflow → branch `master`.

Các lần sau merge master tự deploy phần có thay đổi. Sửa `smart_contract/**` kiểm tra lại cả FE/BE nhưng **không tự deploy contract**. Export ABI/address Sepolia đúng trước khi merge. Không chạy `npm run dev:local` trên cloud.

Nên yêu cầu check **verify** thành công trước khi merge master. Chỉ đổi secrets/env sẽ không kích hoạt push: chạy workflow thủ công để cập nhật.

## 5. Kiểm tra và khôi phục

Sau deploy: đăng nhập Firebase/MetaMask, kiểm tra Sepolia, trưng bày ảnh, chặn ảnh trùng, yêu cầu/admin duyệt, mint, bán/mua bằng hai ví và hỏi Groq. Kiểm tra log không có lỗi CORS/rate limit/proxy.

Backup PostgreSQL và volume bằng chứng trước thay đổi schema. Revert commit và chạy workflow để khôi phục code; rollback code **không rollback database**. Migration phải tương thích với phiên bản đang chạy trong lúc chuyển giao.

Kiểm duyệt vẫn ở API; `ArtNFTAuthorized` chưa deploy. Các NFT hiện tại giữ nguyên contract.

## Tài liệu nền tảng

- [Vercel monorepo / Root Directory](https://vercel.com/docs/monorepos)
- [Vercel GitHub Actions và prebuilt deployment](https://vercel.com/guides/how-can-i-use-github-actions-with-vercel)
- [Fly GitHub Actions](https://fly.io/docs/launch/continuous-deployment-with-github-actions/)
- [Fly Volumes](https://fly.io/docs/volumes/overview/)

## Dependency audit còn cần xử lý

Lockfile đã được tạo và áp dụng các bản sửa trong phạm vi phiên bản hiện tại. `npm audit` vẫn báo dependency mức high (gồm Sharp/Pinata SDK/Firebase và thư viện liên quan). Cần đánh giá và nâng cấp tương thích trước khi coi đây là bản production đã được rà soát bảo mật; CI build/test thành công không thay thế bước đó. Không tự chạy `npm audit fix --force` vì có thể đổi major API.
