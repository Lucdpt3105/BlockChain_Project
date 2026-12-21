# ArtMarket — Client

Giao diện marketplace NFT của ArtMarket, dùng **Next.js App Router, React và Tailwind CSS**. Frontend hiện tại không còn dùng Vite. README này mô tả mã hiện tại; không phải báo cáo rằng các dịch vụ đang chạy hoặc mọi chức năng đã được kiểm thử.

## 1. Client làm gì?

- Hiển thị tác phẩm, chi tiết NFT, nghệ sĩ và bộ sưu tập.
- Đăng nhập/đăng ký bằng ví; có luồng email dùng Firebase.
- Tải ảnh, chuẩn bị metadata, mint và giao dịch NFT qua MetaMask.
- Cập nhật hồ sơ, quản lý bộ sưu tập và mở giao diện quản trị khi có quyền.
- Gửi câu hỏi AI qua backend; AI là dịch vụ tùy chọn.

```text
Trình duyệt → Next.js → Express API → PostgreSQL / lưu trữ ảnh
     └──────→ MetaMask → smart contract Ethereum
                         Express → AI service → model local
```

Kết nối ví không đồng nghĩa đã đăng nhập: đăng nhập còn cần ký thông điệp xác thực. Chữ ký đăng nhập không phải giao dịch mint/mua NFT.

## 2. Chuẩn bị

- Node.js và npm. Nên dùng **Node.js 22.13+ thuộc nhánh 22 LTS** hoặc một bản LTS chẵn mới hơn cho toàn bộ dự án, gồm Hardhat 3. Tránh dùng nhánh Node lẻ như 23 để giảm lỗi tương thích.
- Backend hoạt động ở `http://127.0.0.1:4002` nếu dùng cấu hình local mặc định.
- MetaMask và Hardhat local nếu muốn mint/mua/bán; chỉ xem dữ liệu không cần xác nhận giao dịch ví.
- Firebase chỉ cần cho luồng đăng ký/đăng nhập email.

Kiểm tra trong terminal:

```powershell
node --version
npm --version
```

Nếu báo không nhận diện lệnh, cài Node.js rồi mở terminal mới. Xem [hướng dẫn toàn dự án](../README.md) và [hướng dẫn backend](../backend/README.md) để khởi động database, blockchain và API trước.

## 3. Cài và chạy lần đầu trên Windows

Dùng **PowerShell**. Các lệnh dưới đây bắt đầu từ thư mục gốc dự án; không chạy `cd client` thêm lần nữa nếu terminal đã ở trong `client`.

```powershell
cd client
npm install --package-lock=false
```

Dự án hiện bỏ theo dõi lockfile trong `.gitignore`; hướng dẫn này giữ cách cài của README gốc, không thay đổi chính sách đó.

Nếu chưa có `.env.local`, tạo bản sao:

```powershell
Copy-Item .env.example .env.local
```

**Không ghi đè `.env.local` đã có cấu hình.** Mở file đó và kiểm tra:

```dotenv
NEXT_PUBLIC_API_URL=
BACKEND_API_URL=http://127.0.0.1:4002
```

Sau đó chạy:

```powershell
npm run dev
```

Giữ terminal mở. Mở địa chỉ Next.js in ra, mặc định **http://127.0.0.1:3000**. Nhấn `Ctrl+C` trong terminal để dừng. Sau khi sửa biến môi trường, dừng và chạy lại.

### Hai địa chỉ API khác nhau thế nào?

| Biến | Ý nghĩa |
| --- | --- |
| `BACKEND_API_URL` | Địa chỉ Express mà Next.js gọi khi render phía server, chạy Server Actions và proxy. Không thêm `/api` ở cuối. |
| `NEXT_PUBLIC_API_URL` | Địa chỉ gốc API cho trình duyệt. Để trống khi dùng proxy Next.js cùng nguồn. Không thêm `/api` ở cuối. |

`next.config.mjs` chuyển `/api/*` và `/uploads/*` sang backend. Ví dụ, trình duyệt gọi `http://127.0.0.1:3000/api/artworks`, Next.js chuyển tiếp tới `http://127.0.0.1:4002/api/artworks`.

Nếu chạy backend bằng `npm run dev` thay vì `dev:local`, backend mặc định dùng cổng **4000**; sửa `BACKEND_API_URL` cho khớp. Chỉ đổi `NEXT_PUBLIC_API_URL` là chưa đủ vì render phía server và xác thực vẫn dùng `BACKEND_API_URL`.

## 4. Firebase và đăng nhập mạng xã hội

Firebase gửi email xác thực cho đăng ký bằng email, ví và mạng xã hội. Tài khoản mới chưa xác thực email sẽ chưa được cấp phiên đăng nhập KRYPT.

1. Trong Firebase Console, tạo/chọn dự án và đăng ký ứng dụng Web.
2. Bật **Email/Password**, **Email link (passwordless sign-in)**, **Google** và **Facebook** trong Authentication. Với Facebook, nhập App ID/App Secret trong Firebase và đăng ký OAuth redirect URI mà Firebase cung cấp trong Meta for Developers. Giữ tùy chọn một tài khoản cho mỗi email.
3. Kiểm tra mục Authorized domains cho hostname local thực tế và tên miền triển khai. Nếu Firebase không cho phép hostname đang dùng, chọn hostname được hỗ trợ rồi cập nhật đồng bộ URL client/backend.
4. Điền cấu hình Web vào `client/.env.local`: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`.
5. Cấu hình Firebase Admin cùng dự án ở backend theo [README backend](../backend/README.md#6-firebase-và-ai-tùy-chọn).
6. Khởi động lại client/backend, đăng ký rồi kiểm tra email xác thực, kể cả thư rác.
7. Trong Authentication → Templates, đặt **Action URL** cho email về `http://127.0.0.1:3000/verify-email` khi chạy local hoặc `https://<domain>/verify-email` khi triển khai. Trang này xử lý cả xác thực email, email link và chuyển tiếp mã đặt lại mật khẩu. Xác thực thành công đưa về `/login?verified=1`, không tự đăng nhập KRYPT. Email link cần hostname được Firebase Hosting hỗ trợ/cho phép theo cấu hình dự án.
8. Với Discord, tạo OAuth2 application, đăng ký redirect `http://127.0.0.1:3000/auth/discord/callback` (production dùng đúng domain HTTPS), và điền `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` ở **backend/.env**. Quyền yêu cầu: `identify email`; email Discord phải được xác thực. Không đưa client secret vào client.

Bốn nút Ví MetaMask, Discord, Facebook và Google tự tạo tài khoản khi chưa có. Với ví mới, nhập email rồi ký xác nhận; ví chỉ được gắn sau khi mở email. Nếu email đã có tài khoản, liên kết vào tài khoản đó sau khi chứng minh quyền sở hữu email, giữ nguyên ID/dữ liệu/mật khẩu cũ. Trường hợp Facebook báo email đã thuộc phương thức khác, credential tạm được giữ trong tab tối đa 30 phút để tự liên kết sau bước email; nên mở email trong cùng trình duyệt. Khi mở email trên thiết bị khác, nhập lại email để hoàn tất xác thực.

Biến `NEXT_PUBLIC_*` được đưa vào mã trình duyệt: **không đặt private key hay bí mật server vào đó**. Service account/private key Firebase chỉ đặt ở backend. Cấu hình Web không thay thế việc cấu hình bảo mật Firebase.

### Hoàn tất OAuth trên production `artkrypt.tech`

Repo hiện cấu hình Firebase project `blockchain-99dd0`. Kiểm tra project trên production khớp project này trước khi sao chép callback. Giữ nguyên project để giữ UID và các tài khoản hiện có.

**1. Firebase Console**

- Trong Authentication → Settings → Authorized domains, thêm `artkrypt.tech`. Nếu phục vụ đăng nhập trên `www.artkrypt.tech`, thêm cả hostname đó; chọn `https://artkrypt.tech` làm origin chính cho callback.
- Trong Sign-in method, bật Email/Password, Email link và Google; chọn email hỗ trợ của nhóm cho Google. Bật Facebook sau khi có App ID/App Secret ở bước 2. Giữ chế độ một tài khoản cho mỗi email.
- Trong Authentication → Templates → Customize action URL, đặt `https://artkrypt.tech/verify-email`. Chỉ đổi sau khi frontend mới chứa handler đã được deploy. Firebase dùng action URL chung cho các template.
- Giữ `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=blockchain-99dd0.firebaseapp.com` nếu production dùng cùng project như repo. Thêm domain website vào Authorized domains không tự biến website thành authDomain của Firebase. Chỉ đổi authDomain khi đã thiết lập custom auth domain/Hosting/proxy theo tài liệu Firebase.
- Trong Google Cloud → Google Auth Platform, kiểm tra Branding/Support email và Audience/Publishing status phù hợp với người dùng thật. Nếu sửa OAuth client, origin website là `https://artkrypt.tech`, callback Firebase là `https://blockchain-99dd0.firebaseapp.com/__/auth/handler`.

**2. Meta for Developers — Facebook**

- Tạo/chọn app có Facebook Login; khai báo website `https://artkrypt.tech` và App Domain `artkrypt.tech`.
- Trong Facebook Login → Settings → Valid OAuth Redirect URIs, dán chính xác redirect URI được Firebase provider Facebook hiển thị. Với authDomain trong repo: `https://blockchain-99dd0.firebaseapp.com/__/auth/handler`.
- Điền App ID/App Secret vào provider Facebook trong Firebase Console; mã hiện tại không dùng các biến `FACEBOOK_CLIENT_SECRET` ở frontend/backend.
- Hoàn tất các yêu cầu xuất bản trong Meta dashboard, gồm Privacy Policy và hướng dẫn/callback xóa dữ liệu; chuyển Live/Publish và hoàn tất review/xác minh mà dashboard yêu cầu cho quyền sử dụng. Khi app còn Development, thử bằng tài khoản có role trên Meta app trước, rồi kiểm tra lại bằng tài khoản ngoài nhóm sau khi xuất bản. Không dùng URL chính sách/xóa dữ liệu chưa tồn tại.

**3. Discord Developer Portal**

- Tạo/chọn application → OAuth2 → Redirects, thêm đúng `https://artkrypt.tech/auth/discord/callback`.
- Sao chép Client ID và Client Secret vào secrets backend với tên `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`.
- Code tự yêu cầu scope `identify email`; không cần thêm bot vào server Discord. Email của tài khoản Discord thử nghiệm phải được xác thực.

**4. Biến môi trường production và deploy**

Frontend trong Vercel → Environment Variables → Production:

```dotenv
NEXT_PUBLIC_SITE_URL=https://artkrypt.tech
NEXT_PUBLIC_FIREBASE_PROJECT_ID=blockchain-99dd0
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=blockchain-99dd0.firebaseapp.com
```

Giữ `NEXT_PUBLIC_FIREBASE_API_KEY` và `NEXT_PUBLIC_FIREBASE_APP_ID` của cùng ứng dụng Web trong Firebase; giữ `BACKEND_API_URL` trỏ origin Express đang chạy trên Fly, không thêm `/api`. Thay đổi `NEXT_PUBLIC_*` cần build/deploy lại frontend.

Backend trong Fly → Secrets: đặt `CLIENT_URL=https://artkrypt.tech`, bổ sung `DISCORD_CLIENT_ID`/`DISCORD_CLIENT_SECRET`; giữ `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` của cùng Firebase project và `DATABASE_URL` của Neon hiện tại. Không chép toàn bộ `.env` local lên production vì file local có URL và database local.

Deploy backend mới trước, đợi `/ready` thành công và release migration hoàn tất, rồi deploy frontend mới. [`backend/fly.toml`](../backend/fly.toml) đã có `release_command = "npx prisma migrate deploy"`, nên migration `20261221000000_social_auth` được áp dụng trong release. Nếu dùng quy trình ngoài Fly, chạy migration trong môi trường backend production với đúng `DATABASE_URL`; không chạy `db push` trên Neon production.

Repo dùng [GitHub Actions](../.github/workflows/deploy.yml) để deploy khi code lên `master` hoặc workflow được chạy thủ công; Vercel Git integration trong `client/vercel.json` đang tắt. Workflow deploy cần `FLY_APP_NAME`, Vercel IDs và tokens đã cấu hình theo [DEPLOYMENT.md](../DEPLOYMENT.md). Sau khi cấu hình console/secrets, đưa các thay đổi OAuth lên nhánh deploy và theo dõi cả job backend/client thành công.

**5. Kiểm tra nghiệm thu**

- `/login` và `/register` hiển thị bốn nút theo lưới 2×2.
- `/auth/discord/callback` khi thiếu `state`/`code` chuyển về `/login?authError=discord_cancelled`, không trả 404. Tài liệu `/api/openapi.json` có `/api/auth/email/complete` và `/api/auth/discord/authorize`.
- Dùng email mới cho từng phương thức: chưa mở email thì không có phiên KRYPT; mở liên kết xong về `/login?verified=1`, đăng nhập lại thành công.
- Tạo tài khoản bằng email trước, rồi dùng cùng email với provider: cuối luồng vẫn một bản ghi `User`, ID và dữ liệu cũ giữ nguyên. Kiểm tra cả Facebook báo credential khác, và ví mới nhập email trùng tài khoản cũ.
- Đăng nhập lại bằng provider đã liên kết, kiểm tra đăng xuất, gửi lại liên kết, liên kết hết hạn và mở email trên thiết bị khác.

Luồng ví/mạng xã hội mới dùng Firebase **Email Link**. Theo [Firebase Auth limits](https://firebase.google.com/docs/auth/limits), Spark có giới hạn **5 email link/ngày**; kiểm tra gói/quota dự án để lên kế hoạch kiểm thử và vận hành. Việc nâng gói/bật billing là thao tác riêng của chủ dự án.

Tài liệu chính thức: [Google](https://firebase.google.com/docs/auth/web/google-signin), [Facebook](https://firebase.google.com/docs/auth/web/facebook-login), [email action URL](https://firebase.google.com/docs/auth/customize-auth-emails), [Email Link](https://firebase.google.com/docs/auth/web/email-link-auth), [Discord OAuth2](https://docs.discord.com/developers/topics/oauth2).

## 5. Thử một luồng NFT thủ công

1. Chạy database → Hardhat → deploy/export contract → backend → client theo [README gốc](../README.md#chạy-local).
2. Trong MetaMask, thêm mạng local: RPC `http://127.0.0.1:8545`, chain ID `31337`, ký hiệu `ETH`.
3. Dùng một tài khoản thử nghiệm được Hardhat cấp. **Không dùng khóa Hardhat cho ví có tiền thật.**
4. Đăng ký/đăng nhập bằng ví và chấp thuận thông điệp chữ ký sau khi kiểm tra nội dung.
5. Mở `/create`, tải ảnh và nhập thông tin. Xác nhận giao dịch mint trong MetaMask rồi chờ hệ thống ghi nhận.
6. Thực hiện niêm yết từ giao diện tác phẩm của bạn; có thể cần giao dịch approve trước giao dịch niêm yết.
7. Đăng xuất/chuyển sang tài khoản thử nghiệm thứ hai, đăng nhập lại rồi mua tác phẩm đang bán. Tài khoản mua cần đủ ETH thử nghiệm cho giá và phí gas.
8. Mở lại chi tiết tác phẩm để kiểm tra chủ sở hữu, trạng thái và lịch sử.

Upload ảnh thành công chưa có nghĩa đã mint; giao dịch được gửi chưa có nghĩa đã được xác nhận. Nếu dừng giữa chừng, kiểm tra trạng thái/giao dịch trước khi thử lại để tránh tạo thêm NFT.

## 6. Các trang và thư mục chính

| Đường dẫn | Nội dung |
| --- | --- |
| `/`, `/gallery` | Marketplace, danh sách tác phẩm |
| `/artworks/[id]`, `/artists/[walletAddress]` | Chi tiết tác phẩm và nghệ sĩ |
| `/collections`, `/collections/[id]` | Bộ sưu tập |
| `/login`, `/register` | Đăng nhập và đăng ký |
| `/forgot-password`, `/reset-password`, `/verify-email` | Khôi phục và xác thực email |
| `/create` | Tạo NFT |
| `/profile`, `/profile/{personal,collections,security,wallet}` | Hồ sơ và bảo mật |
| `/dashboard`, `/dashboard/profile`, `/dashboard/collection` | Các trang dashboard |
| `/admin`, `/admin/{artworks,categories,collections,users}` | Quản trị, yêu cầu vai trò `ADMIN` |
| `/about`, `/how-it-works` | Giới thiệu và hướng dẫn |

- `app/`: route App Router, layout, trạng thái tải/lỗi; `app/actions/auth.js` xử lý xác thực phía server.
- `app/lib/server-api.js`: tải dữ liệu API phía server.
- `src/components/`, `src/context/`, `src/hooks/`: giao diện và trạng thái tương tác; `src/components/ui/` chứa thành phần shadcn/ui.
- `src/contracts/`: ABI và địa chỉ contract được export từ `smart_contract`, không tự đoán địa chỉ.
- `src/index.css`, `tailwind.config.js`: kiểu dáng chung và cấu hình Tailwind.
- `src/utils/api.js`, `src/utils/firebaseAuth.js`: gọi API và Firebase phía trình duyệt.

## 7. Lệnh đóng gói

Chạy trong `client`:

```powershell
npm run build
npm run start
```

`build` tạo bản production trong `.next`; `start` chạy bản đã build, không thay thế `dev` khi chỉnh sửa hằng ngày. Script hiện chưa có `npm test` hoặc `npm run lint`. Build thành công không chứng minh các giao dịch MetaMask hay AI đã hoạt động.

Khi triển khai thật, cần HTTPS, backend truy cập được từ máy chạy Next.js, cấu hình Firebase/tên miền phù hợp, và RPC/contract đúng mạng. Không dùng khóa ví Hardhat hoặc coi ảnh local là IPFS công khai. Biến `NEXT_PUBLIC_*` cần đúng khi build. Phiên đăng nhập production dùng cookie `Secure`, nên không lấy việc chạy HTTP local bằng `start` làm phép thử đăng nhập production đầy đủ.

## 8. Lỗi thường gặp

| Hiện tượng | Kiểm tra / cách xử lý |
| --- | --- |
| Không tìm thấy `package.json` | Terminal phải ở `client`; dùng `Get-Location` để xem vị trí. |
| Không kết nối được máy chủ / gallery trống | Mở `http://127.0.0.1:4002/health`, kiểm tra log backend và `BACKEND_API_URL`. Gallery trống cũng có thể do chưa có tác phẩm. |
| Cổng 3000 bị chiếm | Kiểm tra terminal cũ và dừng đúng tiến trình bằng `Ctrl+C`; không tắt tiến trình lạ. Nếu đổi cổng, cập nhật `CLIENT_URL` hoặc `LOCAL_CLIENT_URL` ở backend và khởi động lại. |
| Không thấy MetaMask / sai mạng | Kiểm tra extension, mở khóa ví, chọn chain `31337` và bật Hardhat. |
| Đăng nhập ví bị từ chối | Kiểm tra hostname/cổng client có khớp backend; dùng nhất quán `127.0.0.1`, không đổi qua lại với `localhost`. Tạo lại yêu cầu đăng nhập nếu nonce cũ. |
| Firebase chưa được cấu hình | Điền đủ bốn biến Web, kiểm tra backend Admin cùng dự án rồi khởi động lại. |
| `auth/unauthorized-domain` / `auth/operation-not-allowed` | Kiểm tra Authorized domains và phương thức Email/Password trong Firebase Console. |
| `/admin` trả 403 | Tài khoản cần quyền `ADMIN`; xem cách cấp quyền trong README backend, sau đó đăng nhập lại. |
| NFT mất khỏi danh sách sau khi restart Hardhat | Chain local bị đặt lại nhưng database còn dữ liệu. Deploy/export lại đúng chain; không xóa database vội. |
| AI báo chưa sẵn sàng | Marketplace vẫn dùng được; xem [hướng dẫn AI](../ai_service/README.md). Không tự đổi sang cổng Ollama nếu AI service đang cấu hình giao thức khác. |

Không gửi `.env.local`, private key, refresh token hay nội dung cookie khi nhờ hỗ trợ. Chỉ gửi thông báo lỗi đã che thông tin nhạy cảm.
