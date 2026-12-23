# ARTKRYPT · Web3

## 1. Tổng quan đề tài

Đồ án INT1334-3 – Lập trình Web. KRYPT cho phép nghệ sĩ đăng ảnh trưng bày miễn phí, tạo bộ sưu tập và chuyển tác phẩm thành NFT để giao dịch trên Ethereum thử nghiệm. Người xem có thể tìm tranh, bình luận, thích tác phẩm và theo dõi nghệ sĩ.

[Website production](https://artkrypt.tech/) · [API production](#api-production) · [Chạy local](#local) · [Kiểm thử](#tests) · [Triển khai](#deploy) · [Mở rộng lên 10.000 người dùng](SCALE.md)

## 2. Kiến trúc hệ thống

![Kiến trúc hệ thống ArtKrypt với các luồng API, xác thực, dữ liệu, blockchain và trợ lý](docs/images/artkrypt-architecture.png)

*Hình 1. Các thành phần và luồng xử lý chính của ArtKrypt.*

### 2.1. Giao diện và vòng đời yêu cầu

Next.js App Router render các trang công khai như gallery, hồ sơ nghệ sĩ và chi tiết tác phẩm trên máy chủ. Người dùng tương tác với React để lọc tác phẩm, điền biểu mẫu và kết nối ví. Server Actions gọi API cho các thao tác xác thực và quản lý cookie HttpOnly. Khi chạy local, Next.js chuyển tiếp `/api` và `/uploads` tới Express qua `BACKEND_API_URL`.

### 2.2. API, xác thực và phân quyền

Express tiếp nhận yêu cầu REST và chia nghiệp vụ theo module Auth, Users, Artworks, Collections, Social, Admin và Assistant. API áp dụng giới hạn tần suất và xác minh access token JWT trên các tuyến được bảo vệ. Các thao tác như sửa bộ sưu tập hoặc duyệt ảnh kiểm tra thêm quyền sở hữu hoặc vai trò ADMIN.

Đăng nhập qua Firebase gửi ID token tới Express để đổi lấy phiên của ứng dụng. Khi đăng nhập bằng ví, frontend lấy nonce, MetaMask ký thông điệp SIWE và Express xác minh chữ ký trước khi cấp phiên. Refresh token được lưu dưới dạng hash trong PostgreSQL và xoay vòng khi làm mới phiên.

### 2.3. Dữ liệu ứng dụng, ảnh và kiểm duyệt

PostgreSQL lưu hồ sơ, bộ sưu tập, tương tác, trạng thái kiểm duyệt và thông tin giao dịch đã đồng bộ. Prisma ánh xạ các quan hệ như nghệ sĩ, chủ sở hữu và tác phẩm để API có thể truy vấn gallery và hồ sơ. Ảnh và metadata dùng Pinata/IPFS khi triển khai theo sơ đồ, hoặc lưu trên ổ đĩa khi chạy local. Cloudinary phục vụ ảnh hồ sơ khi được cấu hình.

Trong luồng đăng tác phẩm, SHA-256 giúp nhận diện tệp trùng và pHash qua Python ImageHash giúp phát hiện hình tương tự. NSFWJS đánh giá nội dung ảnh, chạy trong backend khi phát triển local hoặc qua dịch vụ Railway trong cấu hình Fly.io. Hồ sơ bị cảnh báo có thể được gửi kèm bằng chứng để admin xem xét. Ảnh chờ duyệt được lưu riêng. Kết quả kiểm tra gắn với tệp gốc và có hiệu lực 24 giờ.

### 2.4. Từ tác phẩm trưng bày đến giao dịch NFT

1. Nghệ sĩ đăng ảnh tại `/create`. Tác phẩm đủ điều kiện có thể xuất hiện ở `/gallery` ngay ở dạng trưng bày, chưa phát sinh giao dịch hay phí gas.
2. Khi chuyển tác phẩm thành NFT, chủ tác phẩm liên kết ví rồi ký giao dịch bằng MetaMask. `ArtNFT` xử lý mint và `ArtMarketplace` xử lý niêm yết, mua bán.
3. Ví gửi giao dịch tới mạng đã chọn. Express dùng kết nối JSON-RPC riêng để kiểm tra biên nhận và đồng bộ sự kiện về PostgreSQL. Chuỗi lưu trạng thái giao dịch và quyền sở hữu NFT. API phục vụ bản dữ liệu đã đồng bộ cho gallery và marketplace.

### 2.5. Trợ lý hỏi đáp theo tài liệu dự án

Module Assistant kiểm tra hạn mức của người dùng trước khi xử lý câu hỏi. Với Groq, backend tìm theo từ khóa trong `backend/knowledge/`, chọn tối đa bốn mục khớp rồi gửi câu hỏi kèm ngữ cảnh cho mô hình. Môi trường phát triển có thể chạy FastAPI, FAISS và llama.cpp để truy xuất và suy luận cục bộ. Các luồng đăng tác phẩm và giao dịch chạy độc lập với trợ lý.

### 2.6. Công nghệ và cấu trúc mã nguồn

| Thành phần | Công nghệ | Vai trò |
| --- | --- | --- |
| [Giao diện](client/) | Next.js 16 App Router, React 19, Tailwind CSS, Radix UI, React Hook Form, Zod | Render gallery và chi tiết tác phẩm trên server, xử lý biểu mẫu và kết nối ví với ethers.js 5 |
| [API](backend/) | Node.js, Express 4, TypeScript, Prisma 5, ethers.js 6 | Quản lý hồ sơ, tác phẩm, bộ sưu tập, xác minh giao dịch và đồng bộ sự kiện |
| [Dữ liệu](backend/prisma/schema.prisma) | PostgreSQL, Docker Compose | Lưu dữ liệu ứng dụng và trạng thái giao dịch đã đồng bộ |
| Xác thực | Sign-In with Ethereum (SIWE), JWT, Firebase Auth, Discord OAuth | Đăng nhập, liên kết ví và phân quyền USER/ADMIN |
| Kiểm tra ảnh | Multer, Sharp, SHA-256, Python ImageHash, NSFWJS | Tạo ảnh thu nhỏ, phát hiện ảnh trùng hoặc tương tự và cảnh báo nội dung |
| [Hợp đồng](smart_contract/) | Solidity 0.8.34, OpenZeppelin, Hardhat 3, Ignition, viem | Mint NFT, niêm yết và mua bán |
| [Trợ lý tùy chọn](ai_service/) | Python, FAISS, llama.cpp, Groq | Trả lời câu hỏi dựa trên tài liệu dự án |

<a id="local"></a>
## 3. Chạy local trên Windows

Dùng PowerShell, Git, Node.js 24 kèm npm, Docker Desktop đang chạy và Python 3.12 để kiểm tra ảnh. MetaMask cần cho đăng nhập bằng ví và giao dịch. Trợ lý AI có thể tắt.

### 3.1. Cài đặt lần đầu

Nếu đã có mã nguồn, mở terminal ở thư mục gốc và bỏ qua hai lệnh đầu.

```powershell
git clone https://github.com/Lucdpt3105/BlockChain_Project.git
cd BlockChain_Project

npm --prefix backend ci
npm --prefix client ci
npm --prefix smart_contract install --package-lock=false

python -m venv backend/.venv-verification
.\backend\.venv-verification\Scripts\python.exe -m pip install -r backend/requirements-verification.txt
```

### 3.2. Khởi động từ thư mục gốc

```powershell
npm run dev:local
```

[Script khởi động](scripts/dev-local.mjs) tạo các tệp cấu hình còn thiếu từ mẫu, bật PostgreSQL, khởi động hoặc dùng lại Hardhat, triển khai hợp đồng và xuất ABI cùng địa chỉ. Sau đó script đồng bộ schema bằng Prisma `db push`, tạo Prisma Client, biên dịch backend và chạy ứng dụng.

| Dịch vụ | Địa chỉ local | Cách kiểm tra |
| --- | --- | --- |
| Web | <http://127.0.0.1:3000> | Mở [gallery](http://127.0.0.1:3000/gallery) |
| Express | <http://127.0.0.1:4002/health> | [Readiness](http://127.0.0.1:4002/ready) trả HTTP 200 khi truy vấn được DB |
| PostgreSQL | `127.0.0.1:5433` | `docker compose ps` |
| Hardhat | `http://127.0.0.1:8545` | Thêm mạng vào MetaMask với chain ID `31337` và ký hiệu `ETH` |

Dùng tài khoản thử nghiệm do Hardhat cấp. Khi khởi động lại node, dữ liệu blockchain trong bộ nhớ mất đi trong khi PostgreSQL vẫn giữ dữ liệu. Nếu NFT cũ không khớp, kiểm tra bằng `npm --prefix backend run seed:status` trước khi tạo dữ liệu mới.

Nhấn **Ctrl+C** để dừng các tiến trình do script mở. Dừng riêng PostgreSQL bằng `docker compose stop postgres_db`. Nếu script báo cổng bị chiếm, kiểm tra cả `3000`, `4002`, `8000` và `8080` kể cả khi chưa bật AI.

### 3.3. Cấu hình và dữ liệu demo

| Mẫu | Tệp sử dụng | Ghi chú |
| --- | --- | --- |
| [backend/.env.example](backend/.env.example) | `backend/.env` | Runner local lấy thông tin DB từ Docker, dùng lưu trữ cục bộ và RPC Hardhat. Cấu hình thêm Firebase, Discord, Cloudinary hoặc Groq nếu cần. |
| [client/.env.example](client/.env.example) | `client/.env.local` | Để trống `NEXT_PUBLIC_API_URL` để Next.js chuyển tiếp yêu cầu tới `BACKEND_API_URL`. |
| [ai_service/.env.example](ai_service/.env.example) | `ai_service/.env` | Xem [cách chuẩn bị mô hình GGUF, FAISS và llama-server](ai_service/README.md). Backend có thể dùng `GROQ_API_KEY` khi AI local lỗi hoặc tắt. |

Mở terminal thứ hai tại thư mục gốc khi ứng dụng đang chạy. Chỉ chạy seed trên môi trường demo vì lệnh này ghi vào cả database và blockchain local. Cần Internet để tải ảnh mẫu.

```powershell
npm --prefix backend run seed:local
```

Để thử trang quản trị, thay email bên dưới bằng tài khoản đã đăng ký, chạy lệnh rồi đăng nhập lại tại `/admin`. Có thể thay `--email` bằng `--wallet` kèm địa chỉ ví. Xem [hướng dẫn quản trị](Myself/ADMIN-CRUD.md).

```powershell
npm --prefix backend run admin:grant -- --local --email "ban@example.com"
```

<a id="api"></a>
## 4. REST API

<a id="api-production"></a>
### 4.1. API production

Base URL của API là `https://krypt-backend.fly.dev`. Website trên Vercel dùng tên miền [artkrypt.tech](https://artkrypt.tech/).

| Endpoint | Mục đích |
| --- | --- |
| [GET /health](https://krypt-backend.fly.dev/health) | Kiểm tra tiến trình Express có phản hồi |
| [GET /ready](https://krypt-backend.fly.dev/ready) | Kiểm tra API có kết nối được PostgreSQL |
| [GET /api/artworks?page=1&limit=12](https://krypt-backend.fly.dev/api/artworks?page=1&limit=12) | Lấy trang đầu của Gallery |
| [GET /api/artworks/marketplace](https://krypt-backend.fly.dev/api/artworks/marketplace) | Lấy dữ liệu chợ NFT |
| [GET /api/collections](https://krypt-backend.fly.dev/api/collections) | Lấy các bộ sưu tập công khai |
| [GET /api/assistant/status](https://krypt-backend.fly.dev/api/assistant/status) | Xem trạng thái và nhà cung cấp trợ lý |
| [Swagger UI](https://krypt-backend.fly.dev/api/docs/) · [OpenAPI JSON](https://krypt-backend.fly.dev/api/openapi.json) | Xem tài liệu API và thử các endpoint đã được mô tả |

Thử truy vấn Gallery trên production bằng PowerShell. Kết quả có `artworks`, `total`, `page` và `pages`.

```powershell
$apiBase = 'https://krypt-backend.fly.dev'
Invoke-RestMethod "$apiBase/api/artworks?page=1&limit=12"
```

Khi chạy local, dùng base URL `http://127.0.0.1:4002` với cùng đường dẫn. [Swagger UI local](http://127.0.0.1:4002/api/docs/) · [OpenAPI JSON local](http://127.0.0.1:4002/api/openapi.json).

### 4.2. Endpoint theo chức năng

Ghép đường dẫn trong bảng với base URL của môi trường đang dùng. Với endpoint yêu cầu đăng nhập, gửi header `Authorization: Bearer <access_token>` bằng access token KRYPT của môi trường đó.

| Chức năng | Phương thức và đường dẫn | Quyền |
| --- | --- | --- |
| Xác thực email và Firebase | `POST /api/auth/email/prepare`, `POST /api/auth/email/complete`, `POST /api/auth/firebase/exchange` | Mã xác thực hoặc Firebase ID token tùy bước |
| Đăng nhập ví | `GET /api/auth/nonce`, `POST /api/auth/verify` | Lấy nonce rồi ký thông điệp SIWE |
| Phiên đăng nhập | `POST /api/auth/refresh`, `POST /api/auth/logout` | Refresh token |
| Hồ sơ | `GET /api/users/:walletAddress` | Công khai |
| Tài khoản | `GET /api/users/me`, `PUT /api/users/profile`, `POST /api/users/me/avatar` | Đăng nhập |
| Gallery và chợ | `GET /api/artworks?page=1&limit=12`, `GET /api/artworks/marketplace`, `GET /api/artworks/:id` | Công khai |
| Kiểm tra và đăng ảnh | `POST /api/artworks/verifications/check`, `POST /api/artworks/upload` | Đăng nhập, multipart với trường `image` |
| Mint và đồng bộ | `POST /api/artworks/:id/prepare-mint`, `POST /api/artworks/:id/confirm-mint`, `POST /api/artworks/:id/sync` | Đăng nhập |
| Xem bộ sưu tập | `GET /api/collections`, `GET /api/collections/:id` | Công khai |
| Quản lý bộ sưu tập | `POST /api/collections`, `PUT /api/collections/:id`, `DELETE /api/collections/:id` | Đăng nhập, kiểm tra quyền sửa |
| Thêm hoặc gỡ tranh | `POST /api/collections/:id/artworks`, `DELETE /api/collections/:id/artworks` | Chủ bộ sưu tập |
| Tương tác | `PUT /api/social/artworks/:id/like`, `POST /api/social/artworks/:id/comments`, `PUT /api/social/artists/:id/follow` | Đăng nhập |
| Trợ lý | `GET /api/assistant/status` công khai, `GET /api/assistant/quota` và `POST /api/assistant/chat` cần đăng nhập | Theo hạn mức tài khoản khi chat |
| Quản trị | `GET /api/admin/overview`, `GET /api/admin/users`, `GET /api/artworks/verifications/admin/queue` | ADMIN |

<a id="tests"></a>
## 5. Kiểm thử

Chạy từ thư mục gốc sau khi cài đặt. Bộ kiểm tra ảnh dùng PostgreSQL Docker local và giả lập kết quả mô hình. Xem thêm [kịch bản thử API](backend/API-TESTING.md).

```powershell
npm --prefix backend run test:api
npm --prefix backend run test:verification
npm --prefix backend run test:rpc
npm --prefix smart_contract test
npm --prefix client run build
```

<a id="deploy"></a>
## 6. Triển khai

![Mô hình triển khai ArtKrypt trên Vercel, Fly.io, Neon và Ethereum Sepolia](docs/images/artkrypt-deployment.png)

*Hình 2. Mô hình triển khai và các đường kết nối tới Ethereum Sepolia.*

Vercel chạy Next.js và Fly.io chạy Express trong container Docker. Backend kết nối Neon PostgreSQL, dùng Fly Volume cho các tệp cần giữ giữa các lần khởi động, đồng thời gọi các dịch vụ xác thực, lưu trữ ảnh, kiểm duyệt và trợ lý theo cấu hình.

RPC của ví dùng để gửi giao dịch. RPC của backend dùng để đọc biên nhận và sự kiện, nên hai đường kết nối có thể hoạt động độc lập. Sơ đồ minh họa Infura làm RPC chính qua `RPC_URL`. Cấu hình Fly.io đặt PublicNode làm điểm dự phòng, chain ID Sepolia là `11155111` và chu kỳ polling là 15 giây. Khi RPC chính gặp lỗi phù hợp như quá hạn mức, timeout hoặc thiếu dữ liệu lịch sử, backend có thể thử RPC dự phòng trên cùng chain.

1. [Triển khai hợp đồng Sepolia](smart_contract/README.md), xuất ABI và địa chỉ, cấu hình RPC cho backend rồi chạy `npm --prefix backend run check:chain`.
2. Chuẩn bị PostgreSQL, chạy migration theo [hướng dẫn triển khai](DEPLOYMENT.md). Cấu hình Fly.io cho API, Pinata cho IPFS và [Railway cho kiểm duyệt ảnh](deploy/railway-nsfw/README.md). Đặt `JWT_SECRET` riêng cho môi trường triển khai và giữ các khóa bí mật ngoài Git.
3. Triển khai Next.js lên Vercel, đối chiếu `CLIENT_URL` và `PUBLIC_API_URL` với tên miền thực. Kiểm tra `/ready`, đăng nhập, tải ảnh và thử giao dịch Sepolia. Xem [cấu hình dịch vụ và dữ liệu mẫu](deploy/README.md).

## 7. Hướng cải tiến

Phương án mở rộng lên 10.000 người dùng trình bày giả định về lưu lượng, thứ tự tối ưu và cách kiểm thử tải theo kiến trúc hiện tại. [Xem báo cáo mở rộng hệ thống](SCALE.md).
