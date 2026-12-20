# ArtMarket

ArtMarket là marketplace học tập để nghệ sĩ giới thiệu tác phẩm, mint NFT, niêm yết và mua bán bằng ví Ethereum thử nghiệm. Ảnh được xử lý và metadata lưu trên IPFS hoặc local storage; thông tin hồ sơ, tác phẩm và bộ sưu tập lưu trong PostgreSQL.

## Stack

- **Frontend:** Next.js App Router, React, Tailwind CSS, React Hook Form, Zod.
- **Backend:** Node.js, Express, TypeScript, REST API.
- **Database:** PostgreSQL, Prisma ORM.
- **Blockchain:** Solidity, Hardhat, ethers.js, MetaMask.
- **Trợ lý dự án:** dịch vụ AI/RAG riêng trong `ai_service/` (tùy chọn khi chạy local).

Frontend dùng Context API cho trạng thái ví/marketplace. Trang chủ, gallery, hồ sơ nghệ sĩ, tác phẩm và bộ sưu tập được render phía server khi cần dữ liệu mới; trang giới thiệu dùng ISR theo chu kỳ một giờ; các trang hướng dẫn được render tĩnh. Xác thực chữ ký ví được gọi qua Next.js Server Action. Hai form tạo tác phẩm và cập nhật hồ sơ dùng React Hook Form + Zod.

## Yêu cầu môi trường

- Node.js **20.9 trở lên** và npm.
- Docker Desktop.
- MetaMask nếu muốn thực hiện giao dịch blockchain.

## Chạy local

Mỗi khối dưới đây chạy trong một terminal riêng. Tại lần cài đầu tiên, chạy `npm install --package-lock=false` trong `client`, `backend` và `smart_contract`. Lockfiles bị bỏ tracking theo yêu cầu của dự án.

### 1. PostgreSQL

Tại thư mục gốc:

```powershell
docker compose up -d postgres_db
```

Docker công bố PostgreSQL ở `127.0.0.1:5433` để tránh đụng PostgreSQL cài sẵn trên Windows. Volume `postgres_data` giữ dữ liệu giữa các lần khởi động.

### 2. Hardhat local chain

```powershell
cd smart_contract
npm install --package-lock=false
npm run node -- --hostname 127.0.0.1
```

Ở terminal khác:

```powershell
cd smart_contract
npm run deploy:local
npm run export:frontend
```

Hardhat RPC dùng `http://127.0.0.1:8545`, chain ID `31337`. Thêm mạng này vào MetaMask và dùng một tài khoản thử nghiệm do Hardhat cung cấp.

### 3. Backend và database schema

```powershell
cd backend
npm install --package-lock=false
Copy-Item .env.example .env
node scripts/local-prisma.cjs db push
npm run build
npm run dev:local
```

Runner local đọc credentials từ container Docker trong bộ nhớ, dùng database tại cổng `5433`, lưu file cục bộ và chạy API ở `http://127.0.0.1:4002`. Không dùng runner local này khi deploy công khai. Kiểm tra API tại `http://127.0.0.1:4002/health`.

### 4. Next.js frontend

```powershell
cd client
npm install --package-lock=false
Copy-Item .env.example .env.local
npm run dev
```

Mở `http://127.0.0.1:3000`. Next.js proxy `/api` và `/uploads` sang backend local. Có thể đặt `BACKEND_API_URL` trong `client/.env.local` nếu backend chạy ở địa chỉ khác.

### 5. Trợ lý AI (tùy chọn)

`ai_service/` là dịch vụ Python riêng. Cài các package trong `ai_service/requirements.txt`, cấu hình theo `ai_service/.env.example`, rồi chạy service theo hướng dẫn trong mã nguồn. Frontend và backend marketplace vẫn chạy được khi AI service tắt.

Để dùng Groq khi AI local tắt hoặc lỗi, đặt `GROQ_API_KEY` trong `backend/.env` (có thể đổi `GROQ_MODEL`; mặc định `openai/gpt-oss-20b`). Backend ưu tiên AI local, sau đó gửi câu hỏi cùng đoạn tài liệu dự án liên quan tới Groq. Khóa API chỉ ở backend, không đặt trong frontend. Nếu không cấu hình Groq, widget vẫn báo AI chưa sẵn sàng khi local tắt. Tài liệu fallback nằm trong `backend/knowledge/`; cập nhật thư mục này khi sửa tài liệu gốc ở `ai_service/knowledge/`.

### Chạy toàn bộ local trong một terminal (Windows)

Sau khi `npm install --package-lock=false` trong `client`, `backend`, `smart_contract` và bật Docker Desktop, chạy tại thư mục gốc:

```powershell
npm run dev:local
```

Launcher tự bật PostgreSQL, Hardhat, deploy/export contract, chuẩn bị schema, build backend, rồi chạy frontend/backend. Nó chỉ bật AI nếu đã có Python `.venv`, FAISS index, `llama-server` trong PATH và file GGUF. Mở `http://127.0.0.1:3000`. Nhấn `Ctrl+C` để dừng các process ứng dụng; container PostgreSQL được giữ để dùng lần sau. Nếu AI thiếu điều kiện chạy, widget báo AI local chưa sẵn sàng. Xem [hướng dẫn AI](ai_service/README.md) để chuẩn bị thủ công.
Nếu cổng `3000` hoặc `4002` đã có phiên dev khác, hãy dừng phiên đó trước khi chạy launcher. Khi frontend/backend được đưa lên Internet nhưng AI vẫn chỉ chạy local, widget sẽ báo AI chưa sẵn sàng trừ khi backend được cấu hình một kết nối riêng đến máy local.

## Các trang chính

Đợt tích hợp A1/Dev giữ Creator Studio, bộ lọc/tìm kiếm và SEO. Đã khôi phục xác minh ảnh và kiểm duyệt từ A1 `ad4e89c`: SHA-256, pHash (Python ImageHash) và NSFWJS `MobileNetV2Mid`, áp dụng cho cả trưng bày và tạo NFT. Khi host, đặt `NEXT_PUBLIC_SITE_URL` thành URL HTTPS của frontend.

### Kiểm tra trùng ảnh và nội dung

- Chọn ảnh trên form đăng tác phẩm để tự động kiểm tra. Ảnh trùng/tương đồng hoặc bị NSFWJS cảnh báo phải được admin xem xét trước khi đăng. Nếu kiểm tra lỗi, hệ thống không đăng ảnh.
- Có thể gửi bằng chứng qua **Chi tiết kiểm tra / Bằng chứng**, xác nhận quyền sử dụng rồi gửi xem xét. Admin xử lý tại `/admin/moderation`, bắt buộc ghi lý do. Phê duyệt thủ công có thể cho phép ảnh bị model cảnh báo (nhằm xử lý kết quả nhận diện nhầm).
- Khi quay lại form: chọn đúng file gốc, rồi chọn hồ sơ cũ trong danh sách để dùng kết quả đã duyệt. Hồ sơ có thời hạn 24 giờ; duyệt lại gia hạn thêm 24 giờ. File thay đổi phải kiểm tra lại.
- Ảnh chờ duyệt lưu trong `backend/private-uploads`, không phục vụ công khai. Ảnh động hiện bị từ chối để tránh chỉ kiểm tra khung hình đầu.
- Cơ chế này bảo vệ API đăng tác phẩm; contract Sepolia hiện tại vẫn dùng mint công khai. Chưa bật `ArtNFTAuthorized`/chữ ký mint của A1 vì cần triển khai contract mới. Model và pHash không bảo đảm nhận diện đúng 100%, và không chứng nhận bản quyền.
- Tác phẩm cũ cần backfill dấu vân tay. Backfill chỉ lập chỉ mục chống trùng, không tự cấp kết quả kiểm duyệt cho ảnh cũ.

Cài môi trường kiểm tra ảnh một lần trong thư mục `backend` (Windows):

```powershell
npm install
python -m venv .venv-verification
.\.venv-verification\Scripts\python.exe -m pip install -r requirements-verification.txt
npx prisma generate
npx prisma db push
npm run fingerprint:backfill
```

Ở môi trường đã quản lý migration chuẩn, áp dụng migration `20261215_restore_verification` bằng `prisma migrate deploy` thay cho `db push`. Không reset database để xử lý lệch lịch sử. Linux dùng `.venv-verification/bin/python`; backend tự tìm venv này, hoặc chỉ định `VERIFICATION_PYTHON`. Venv nằm trong dự án, không cần cài thư viện Python toàn cục. Local mặc định chạy NSFWJS trong backend; khi deploy, Fly gọi service NSFW riêng trên Railway theo [hướng dẫn](deploy/railway-nsfw/README.md). Kiểm duyệt độc lập với AI chat/Groq.

Kiểm thử: `cd backend; npm run test:verification` (PostgreSQL Docker local, schema riêng), `npm run test:admin`. Bộ kiểm thử verification giả lập đầu ra model để kiểm tra nhánh lỗi/cảnh báo; bộ admin chạy model thật trên ảnh tổng hợp.


| Route | Nội dung | Render |
| --- | --- | --- |
| `/` | Marketplace và kết nối ví | SSR |
| `/gallery` | Tác phẩm trưng bày và NFT | SSR |
| `/artworks/[id]` | Chi tiết tác phẩm | SSR, metadata động |
| `/artists/[walletAddress]` | Hồ sơ nghệ sĩ | SSR |
| `/collections` và `/collections/[id]` | Bộ sưu tập nghệ sĩ | SSR |
| `/create` | Đăng trưng bày miễn phí hoặc mint NFT | Client interaction |
| `/dashboard/profile` | Cập nhật hồ sơ | Client interaction |
| `/admin` và `/admin/{artworks,categories,collections,users}` | Quản trị nội dung và tài khoản, Tailwind + shadcn/ui | Client interaction, API bảo vệ bằng ADMIN |
| `/about` | Giới thiệu | ISR, revalidate mỗi giờ |
| `/how-it-works` | Hướng dẫn sử dụng | Static rendering |

## API chính

Mở **Swagger UI** tại `/api/docs/` trên backend (local mặc định <http://localhost:4000/api/docs/>, runner local dùng cổng `4002`). OpenAPI JSON tại `/api/openapi.json`; hỗ trợ JWT Authorize và Try it out cho các API chính. Xem [hướng dẫn demo và kiểm thử API](backend/API-TESTING.md). Chạy `npm run test:api` trong `backend` để kiểm thử HTTP, bộ sưu tập và quota AI.

- `GET /api/artworks`, `GET /api/artworks/:id`, `POST /api/artworks/upload`, `POST /api/artworks/:id/prepare-mint`, `POST /api/artworks/:id/confirm-mint`, `POST /api/artworks/:id/sync`
- `GET /api/users/:walletAddress`, `PUT /api/users/profile`; `GET /api/users` dành cho ADMIN.
- `GET/POST /api/collections`, `GET/PUT/DELETE /api/collections/:id`.
- `POST/DELETE /api/collections/:id/artworks` để thêm hoặc gỡ tác phẩm khỏi bộ sưu tập.
- `GET /api/auth/nonce`, `POST /api/auth/verify`, `POST /api/auth/refresh`, `POST /api/auth/logout`.

Access token JWT sống 15 phút; refresh token được lưu dạng hash trong PostgreSQL, xoay vòng khi làm mới và đặt trong cookie HttpOnly ở Next.js. Vai trò mặc định là `USER`; admin quản lý quyền và trạng thái tài khoản tại `/admin/users`.

Ở `/create`, chọn **Trưng bày miễn phí** để đăng ảnh khi đã đăng nhập, không cần liên kết ví hay trả gas. Ảnh và metadata được lưu trên IPFS, còn tác phẩm hiển thị công khai trong gallery với trạng thái trưng bày; chưa có token và không thể mua bán. Chủ tác phẩm có thể liên kết MetaMask rồi mở trang chi tiết để **Tạo NFT từ tác phẩm này**; sau khi giao dịch mint được xác nhận, NFT có thể được niêm yết. Chọn **Tạo NFT** trong form nếu muốn mint ngay.

## Quản trị nội dung và tài khoản

Giao diện `/admin` sử dụng **Tailwind CSS + shadcn/ui (Radix)**, có tổng quan, tìm kiếm, phân trang, form và hộp xác nhận. Bốn entity được quản trị qua `/api/admin`: Artwork, Category, Collection, User. Artwork dùng lưu trữ/khôi phục; User dùng khóa/mở khóa để bảo toàn lịch sử NFT.

Khi cập nhật từ phiên bản cũ, dừng backend trước rồi chạy trong `backend`:

```powershell
node scripts/local-prisma.cjs db push --skip-generate
npm run prisma:generate
npm run build
```

Cấp quyền cho **một tài khoản đã đăng ký mà bạn chọn**:

```powershell
npm run admin:grant -- --local --email "email-cua-ban@example.com"
# Hoặc: npm run admin:grant -- --local --wallet "0xDiaChiViCuaBan"
npm run dev:local
```

Đăng nhập lại, mở `/admin` hoặc chọn **Quản trị nội dung** trong menu tài khoản. Không có mật khẩu admin mặc định. Xem [hướng dẫn CRUD, endpoint và kiểm thử](Myself/ADMIN-CRUD.md).

## Cấu hình và lưu ý

- Không commit `.env`, khóa riêng, JWT secret hoặc Pinata credentials. Các file `.env.example` chỉ chứa cấu hình mẫu.
- `STORAGE_MODE=local` dành cho demo offline; local simulator không tạo dữ liệu IPFS công khai.
- Smart contract dùng local chain khi demo. Để chạy giao dịch công khai trên Sepolia, deploy và export hai contract theo [hướng dẫn Sepolia](smart_contract/README.md), rồi kiểm tra `npm run check:chain` trong `backend/` trước khi host.
- Các thao tác marketplace phải hoàn tất giao dịch trên chain; backend xác minh receipt rồi mới đồng bộ dữ liệu.
- Xem `Myself/Phase.md` và `Myself/Knowledge.md` để đọc kế hoạch và ghi chú thiết kế của nhóm.

## Deploy Vercel + Fly.io

Bắt đầu tại [`deploy/README.md`](deploy/README.md): API trên Fly, NSFWJS MobileNetV2 riêng trên Railway Free và [dự toán Fly dưới 5 USD/tháng](deploy/BUDGET.md). Fly không nạp model khi dùng remote; local mặc định giữ MobileNetV2Mid.

Xem [DEPLOYMENT.md](DEPLOYMENT.md) để cấu hình PostgreSQL, Pinata, Groq, Fly Volume và GitHub Actions. CI/CD chỉ deploy production từ `master` sau kiểm thử; AI local không cần triển khai.

Sau khi deploy, dùng `npm run seed:exhibition` trong backend để thêm tác phẩm trưng bày mẫu (không mint NFT); xem [lệnh seed production và cấp admin](deploy/README.md#dữ-liệu-trưng-bày-mẫu-và-cấp-admin).

Cả seed local và seed trưng bày dùng tranh thật CC0 từ Cleveland Museum of Art và avatar chân dung public domain từ Wikimedia Commons. Mô tả/bio lưu nguồn và tác giả gốc; tài khoản được ghi rõ là hồ sơ demo. Cần Internet khi tạo mới dữ liệu seed.

Avatar người dùng có thể tải lên Cloudinary từ `/profile/personal` khi backend có `CLOUDINARY_URL`; khóa chỉ nằm ở backend. Gallery hỗ trợ đăng ảnh trưng bày, lọc chủ đề, thích/bình luận tác phẩm và theo dõi nghệ sĩ. Xem [hướng dẫn cấu hình và migration](deploy/README.md#avatar-cloudinary-và-gallery-cộng-đồng).
