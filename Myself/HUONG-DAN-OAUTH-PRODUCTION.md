# Hướng dẫn hoàn tất đăng ký/đăng nhập OAuth cho ArtKrypt

Website production: **https://artkrypt.tech**. Ngày cập nhật: **21/12/2026**.

Hướng dẫn này dùng code hiện có trong repository: Next.js trên Vercel, Express trên Fly.io, PostgreSQL trên Neon và Firebase Authentication. Thực hiện theo thứ tự các mục bên dưới. Tên menu của nhà cung cấp có thể thay đổi; chọn mục có chức năng tương ứng.

## 1. Kết quả cần đạt

- Trang đăng ký và đăng nhập có bốn nút: Ví MetaMask, Discord, Facebook, Google, theo lưới 2×2.
- Người dùng mới bấm một trong bốn nút được dẫn qua quá trình tạo tài khoản và xác thực email.
- Với ví mới, người dùng nhập email và ký thông điệp để chứng minh quyền sở hữu ví.
- Tài khoản mới chưa hoàn tất xác thực email chưa nhận phiên đăng nhập KRYPT.
- Nếu email đã có tài khoản, luồng liên kết dùng lại hồ sơ cũ sau khi xác minh theo code; giữ ID, nội dung và mật khẩu cũ.
- Khi xác thực thành công bằng liên kết email mới, website tạo phiên và chuyển thẳng vào `/profile`. Liên kết xác thực cũ có thể cần đăng nhập lại nếu được mở trên thiết bị khác.

Các tài khoản đã liên kết và xác thực trước đó có thể đăng nhập trực tiếp bằng phương thức của mình. Không cần xác thực lại email ở mỗi lần đăng nhập.

## 2. Hiểu đúng nơi cấu hình và nơi lưu dữ liệu

| Thành phần | Công việc của nó | Nơi bạn thao tác |
| --- | --- | --- |
| Firebase Authentication | Danh tính email/Google/Facebook, gửi email, cấp và kiểm tra Firebase token | Firebase Console |
| Meta app | Cho phép Facebook Login cho sản phẩm | Meta for Developers |
| Discord application | Cấp quyền lấy danh tính và email Discord | Discord Developer Portal |
| Backend Express | Kiểm tra danh tính, liên kết tài khoản, xác thực chữ ký ví, cấp phiên KRYPT | Fly.io |
| Database PostgreSQL | Lưu hồ sơ, liên kết danh tính, ví và token ứng dụng | Neon |
| Frontend Next.js | Giao diện đăng nhập và các callback trên domain website | Vercel |
| GitHub Actions | Kiểm thử rồi deploy backend/frontend | GitHub repository |

Bạn không cần SSH để bật Google/Facebook trong Firebase hoặc xem bảng người dùng trên Neon. Shell backend chỉ cần cho các thao tác vận hành như xem trạng thái migration khi cần.

## 3. Chuẩn bị thông tin

Bạn đã có quyền Owner Firebase. Kiểm tra thêm quyền quản lý Meta app, Discord application, Fly app, Vercel project, GitHub repository và Neon project đang được production sử dụng.

Repo hiện cấu hình Firebase project `blockchain-99dd0`. Đối chiếu với biến môi trường production trước khi dùng các URL bên dưới. Nếu production dùng project khác, thay project ID và Firebase auth domain nhất quán ở mọi nơi.

Ghi tên tài nguyên vào bảng này, không ghi giá trị secret:

| Thông tin | Giá trị |
| --- | --- |
| Website chính | `https://artkrypt.tech` |
| Firebase project trong repo | `blockchain-99dd0` |
| Firebase auth domain trong repo | `blockchain-99dd0.firebaseapp.com` |
| Tên Fly app | `krypt-backend` |
| Backend origin | Điền `https://krypt-backend.fly.dev` hoặc domain API hiện có |
| Vercel project | Điền tên project frontend hiện tại |
| Neon project/branch/database | Điền môi trường production hiện tại |

Giữ project Firebase và database đang phục vụ sản phẩm để giữ người dùng hiện có. Các đoạn có `<...>` hoặc `YOUR-APP` bên dưới là chỗ bạn phải thay bằng thông tin thật.

### Bảng URL cần sao chép

| Dùng ở đâu | Giá trị |
| --- | --- |
| Firebase Authorized domains | `artkrypt.tech` — chỉ hostname |
| Website origin cho cấu hình OAuth khi được yêu cầu | `https://artkrypt.tech` |
| Email action URL của website | `https://artkrypt.tech/verify-email` |
| Callback Google/Facebook qua Firebase hiện tại | `https://blockchain-99dd0.firebaseapp.com/__/auth/handler` |
| Discord OAuth2 Redirect URI | `https://artkrypt.tech/auth/discord/callback` |
| Backend `CLIENT_URL` | `https://artkrypt.tech` |

Callback Google/Facebook do Firebase xử lý. Callback Discord do Next.js xử lý. Sao chép đúng URL cho từng nhà cung cấp.

## 4. Firebase: chọn project và lấy cấu hình Web

1. Mở [Firebase Console](https://console.firebase.google.com/).
2. Chọn project `blockchain-99dd0`, nếu đây đúng là project production đã đối chiếu.
3. Vào biểu tượng bánh răng → **Project settings** → **General**.
4. Kiểm tra **Project ID**.
5. Kéo xuống **Your apps**, chọn ứng dụng Web đang dùng cho ArtKrypt.
6. Trong **SDK setup and configuration**, chọn **Config**.
7. Lấy bốn giá trị tương ứng để dùng ở Vercel:

| Firebase Web config | Biến frontend |
| --- | --- |
| `apiKey` | `NEXT_PUBLIC_FIREBASE_API_KEY` |
| `authDomain` | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` |
| `projectId` | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` |
| `appId` | `NEXT_PUBLIC_FIREBASE_APP_ID` |

Nếu ứng dụng Web và các biến này đã đúng thì giữ nguyên. Quyền Owner mới của bạn không đòi hỏi đổi API key hoặc tạo lại project.

API key Firebase Web là cấu hình định danh ứng dụng; Firebase Admin private key là thông tin bí mật của backend. Xem [giải thích chính thức về API key](https://firebase.google.com/docs/projects/api-keys).

## 5. Firebase: cho phép domain production

1. Vào **Authentication** → **Settings** → **Authorized domains**.
2. Bấm **Add domain**.
3. Nhập `artkrypt.tech`, sau đó lưu.
4. Nếu thực sự cho phép đăng nhập ở `www.artkrypt.tech`, thêm hostname đó.
5. Trong Vercel → project → **Settings → Domains**, kiểm tra domain chính đang hoạt động bằng HTTPS.
6. Nên đưa người dùng về `artkrypt.tech` trước khi bắt đầu đăng nhập nếu website có cả bản `www`.

Giữ `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=blockchain-99dd0.firebaseapp.com` với cấu hình hiện tại. Việc thêm website vào Authorized domains chưa thiết lập Firebase custom auth domain cho website đó.

Hướng dẫn này không yêu cầu chuyển DNS website sang Firebase Hosting.

## 6. Firebase: bật Email/Password, Email Link và Google

### 6.1. Email/Password và Email Link

1. Mở **Authentication → Sign-in method**.
2. Chọn **Email/Password**.
3. Bật **Email/Password**.
4. Bật thêm **Email link (passwordless sign-in)**.
5. Bấm **Save**.

Code dùng Email Link cho bước chứng minh quyền sở hữu email của tài khoản ví/mạng xã hội mới. Chỉ bật Email/Password chưa đủ cho luồng đó. Xem [hướng dẫn Email Link của Firebase](https://firebase.google.com/docs/auth/web/email-link-auth).

### 6.2. Google

1. Trong **Sign-in method**, chọn **Google** hoặc **Add new provider → Google**.
2. Bật **Enable**.
3. Điền tên sản phẩm công khai nếu được yêu cầu, ví dụ `ArtKrypt`.
4. Chọn **Project support email** mà nhóm quản lý được.
5. Bấm **Save**.
6. Kiểm tra chế độ liên kết tài khoản theo email vẫn là một tài khoản cho mỗi email trong phần cài đặt Authentication của project.

Xem [Firebase Google Sign-In](https://firebase.google.com/docs/auth/web/google-signin).

### 6.3. Kiểm tra Google OAuth consent cho người dùng thật

1. Mở [Google Cloud Console](https://console.cloud.google.com/) và chọn cùng project Firebase.
2. Vào **Google Auth Platform**, hoặc mục **OAuth consent screen** nếu giao diện hiển thị tên cũ.
3. Trong **Branding**, kiểm tra tên ứng dụng, email hỗ trợ và thông tin website được yêu cầu.
4. Trong **Audience**, kiểm tra ứng dụng có cho nhóm người dùng production của bạn đăng nhập hay còn giới hạn ở chế độ thử nghiệm.
5. Khi còn Testing, thêm tài khoản thử nghiệm vào **Test users** nếu dashboard yêu cầu.
6. Hoàn tất các mục xuất bản/xác minh mà Google hiển thị cho ứng dụng trước khi mở rộng cho người dùng thật.
7. Nếu cần sửa OAuth Web client hiện có, dùng origin `https://artkrypt.tech` và callback Firebase trong bảng URL ở mục 3; đối chiếu client ID được Firebase provider sử dụng.

Không cần tạo OAuth client trùng lặp khi client Firebase đang dùng đã đúng. Tài liệu: [Google OAuth branding và Web client setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).

## 7. Meta: cấu hình Facebook Login

### 7.1. Tạo hoặc chọn app

1. Mở [Meta for Developers → My Apps](https://developers.facebook.com/apps/).
2. Chọn app hiện tại hoặc bấm **Create App**.
3. Chọn use case hỗ trợ người dùng đăng nhập bằng Facebook theo dashboard hiện hành.
4. Đặt tên sản phẩm, email liên hệ và thông tin mà Meta yêu cầu.
5. Trong cấu hình app, khai báo **App Domains** là `artkrypt.tech`.
6. Nếu có phần **Add Platform → Website**, đặt **Site URL** là `https://artkrypt.tech`.

### 7.2. Đăng ký callback và nối app với Firebase

Trong **Use cases → Facebook Login → Customize → Permissions and features**, tìm quyền **`email`** và bấm **Add**. Kiểm tra `email` và `public_profile` đều có trạng thái cho phép thử nghiệm. Website cần quyền `email` để tạo hoặc liên kết tài khoản; nếu chưa thêm, popup Facebook có thể báo **Invalid Scopes: email** trước khi quay về Firebase.

1. Trong Meta app, mở **Facebook Login → Settings** hoặc mục tùy chỉnh use case Facebook Login.
2. Bật các tùy chọn Web OAuth theo yêu cầu của dashboard.
3. Ở **Valid OAuth Redirect URIs**, nhập:

```text
https://blockchain-99dd0.firebaseapp.com/__/auth/handler
```

4. Lưu cài đặt.
5. Trong **App settings → Basic**, lấy **App ID** và **App Secret**.
6. Quay lại Firebase → **Authentication → Sign-in method → Facebook**.
7. Bật **Enable**, điền App ID và App Secret.
8. So sánh redirect URI Firebase hiển thị với URI vừa lưu ở Meta; ưu tiên giá trị chính xác Firebase hiển thị cho project thực tế.
9. Bấm **Save** trong Firebase.

Code hiện tại không cần biến `FACEBOOK_CLIENT_SECRET` trên Vercel hoặc Fly; hai giá trị của Meta được điền vào provider Firebase. Tài liệu: [Facebook Login qua Firebase](https://firebase.google.com/docs/auth/web/facebook-login).

### 7.3. Cho phép người dùng ngoài nhóm thử nghiệm

1. Trong Meta dashboard, hoàn thiện thông tin ứng dụng và các URL được yêu cầu.
2. Chuẩn bị trang chính sách riêng tư thật của sản phẩm.
3. Chuẩn bị hướng dẫn yêu cầu xóa dữ liệu hoặc callback xóa dữ liệu có triển khai thực tế, tùy lựa chọn của app.
4. Chỉ khai báo những URL đã mở được và có nội dung đúng với sản phẩm.
5. Kiểm tra các yêu cầu về quyền `email`/thông tin hồ sơ và review/xác minh mà dashboard hiển thị.
6. Xuất bản/chuyển **Live** khi các mục yêu cầu đã hoàn tất.
7. Thử bằng một tài khoản Facebook ngoài nhóm quản trị/tester của Meta app.

Nếu chưa có trang chính sách hoặc quy trình xóa dữ liệu, đó là công việc cần hoàn thành trước khi coi Facebook production đã xong. Không mặc định rằng website hiện đã có các trang này. Tham khảo [Meta Facebook Login](https://developers.facebook.com/docs/facebook-login/overview/).

## 8. Discord: tạo application và đăng ký callback

1. Mở [Discord Developer Portal](https://discord.com/developers/applications).
2. Chọn application hiện có hoặc bấm **New Application**.
3. Đặt tên ứng dụng, ví dụ `ArtKrypt`, rồi tạo.
4. Mở **OAuth2**; tìm **Redirects**.
5. Bấm **Add Redirect**, nhập chính xác:

```text
https://artkrypt.tech/auth/discord/callback
```

6. Lưu thay đổi.
7. Lấy **Client ID** và **Client Secret** từ phần thông tin OAuth2/application.
8. Chuẩn bị điền hai giá trị vào Fly secrets ở mục 10.
9. Với tài khoản Discord thử nghiệm, xác nhận email đã được verify trong Discord.

Code tự yêu cầu scope `identify email`. Không cần thêm bot vào một Discord server để đăng nhập website. Tài liệu: [Discord OAuth2](https://docs.discord.com/developers/topics/oauth2).

## 9. Vercel: đặt biến môi trường frontend production

1. Mở [Vercel Dashboard](https://vercel.com/dashboard).
2. Chọn project đang phục vụ `artkrypt.tech`.
3. Mở **Settings → Environment Variables**.
4. Chọn môi trường **Production** khi thêm hoặc sửa biến.
5. Đối chiếu và lưu các giá trị sau:

| Biến | Giá trị production |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `https://artkrypt.tech` |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | `apiKey` của ứng dụng Web đã chọn ở mục 4 |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `blockchain-99dd0.firebaseapp.com` nếu dùng đúng project trong repo |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `blockchain-99dd0` nếu dùng đúng project trong repo |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | `appId` của cùng ứng dụng Web |
| `BACKEND_API_URL` | Origin backend Fly hiện tại, ví dụ `https://<ten-app>.fly.dev`, không thêm `/api` |
| `NEXT_PUBLIC_API_URL` | Giữ URL API production đang hoạt động; cấu hình triển khai của repo dùng origin Fly để upload trực tiếp |

6. Kiểm tra **Settings → General → Root Directory** là `client` theo cấu hình triển khai hiện tại.
7. Kiểm tra **Settings → Domains** có `artkrypt.tech` với trạng thái hợp lệ.
8. Deploy/build lại frontend sau khi lưu các biến; biến `NEXT_PUBLIC_*` được đưa vào bản build.

Thay đổi `client/.env.local` trên máy cá nhân không cập nhật Vercel production. Không điền Firebase Admin private key hay Discord Client Secret vào biến frontend.

## 10. Fly.io: đặt secrets backend production

1. Mở [Fly Dashboard](https://fly.io/dashboard).
2. Chọn app Express đang được `BACKEND_API_URL` trỏ tới.
3. Mở mục **Secrets** của app.
4. Thêm/sửa các biến cần cho OAuth:

| Biến | Giá trị |
| --- | --- |
| `CLIENT_URL` | `https://artkrypt.tech`, không có slash cuối |
| `DISCORD_CLIENT_ID` | Client ID ở mục 8 |
| `DISCORD_CLIENT_SECRET` | Client Secret ở mục 8 |
| `FIREBASE_PROJECT_ID` | Project Firebase đang dùng, trong repo là `blockchain-99dd0` |
| `FIREBASE_CLIENT_EMAIL` | `client_email` của service account thuộc cùng project |
| `FIREBASE_PRIVATE_KEY` | `private_key` của service account, giữ đúng PEM/xuống dòng |

5. Giữ nguyên `DATABASE_URL` Neon production đang hoạt động và các cấu hình RPC, Pinata, Cloudinary, kiểm duyệt, JWT khác.
6. Nếu Fly cho phép stage secrets, có thể lưu chờ deploy rồi đưa vào cùng bản backend mới. Nếu thao tác secret áp dụng ngay, dự kiến app có thể restart theo hành vi dashboard.
7. Triển khai backend theo mục 13.

Nếu chưa có Firebase Admin credentials đúng project: Firebase → **Project settings → Service accounts → Firebase Admin SDK**. Ưu tiên credentials server hiện có nếu chúng đã đúng; chỉ tạo private key mới khi thực sự cần cấu hình lại. Đọc các trường cần thiết từ JSON trong môi trường riêng tư và điền trực tiếp vào Fly. Backend hỗ trợ private key có xuống dòng PEM thật hoặc chuỗi `\n`.

`CLIENT_URL` còn được dùng cho CORS và kiểm tra nguồn ký SIWE, nên phải khớp origin website người dùng truy cập. Production của repo dùng Sepolia, `CHAIN_ID=11155111` trong `backend/fly.toml`.

Không chép toàn bộ `backend/.env` local lên Fly: file local có thể trỏ `127.0.0.1` và PostgreSQL trên máy cá nhân.

## 11. Neon: database và Prisma migration

Không cần tạo một database mới cho task OAuth nếu backend đang dùng Neon production đúng.

1. Mở [Neon Console](https://console.neon.tech/).
2. Chọn đúng project, branch và database mà `DATABASE_URL` trên Fly đang dùng.
3. Xác nhận có bảng `User` của sản phẩm hiện tại.
4. Thực hiện quy trình sao lưu/khôi phục của database trước khi cập nhật production theo [DEPLOYMENT.md](../DEPLOYMENT.md).
5. Để quy trình release backend áp dụng migration mới.

Migration task này là `20261221000000_social_auth`, bổ sung bảng `FirebaseIdentity` để nhiều danh tính cùng liên kết vào một hồ sơ. `AuthToken`, `User` và các bảng khác đã thuộc schema hiện tại.

Trong [`backend/fly.toml`](../backend/fly.toml), repo đã khai báo:

```toml
[deploy]
  release_command = "npx prisma migrate deploy"
```

Vì vậy, deploy image backend mới theo cấu hình này sẽ chạy migration bằng `DATABASE_URL` production trước khi đưa bản mới vào phục vụ. Theo dõi log release để xác nhận migration thành công.

Không cần dán SQL tạo bảng thủ công trong Neon. Không dùng `prisma db push`, `migrate reset` hoặc chạy seed local để hoàn thành OAuth trên production. Nếu release báo lỗi lịch sử migration/schema, giữ nguyên dữ liệu và xử lý nguyên nhân trước khi tiếp tục.

## 12. Kiểm tra code trước khi đưa lên nhánh deploy

Chạy trên máy phát triển, từ thư mục gốc repository. Các lệnh sau không deploy:

```powershell
Push-Location backend
npm run prisma:generate
npm run test:auth
Pop-Location

Push-Location client
npm run build
node scripts/test-auth-ui.cjs
Pop-Location
```

Các lệnh giả định dependencies đã được cài. Nếu là checkout mới, chạy `npm ci` trong từng thư mục tương ứng trước. Bài UI cần Chromium của Playwright; nếu thiếu browser, chạy `npx playwright install chromium` trong `client` rồi thử lại. Bài UI hiện dùng cổng `3136`, cần để cổng này trống và có cấu hình Firebase Web để SDK khởi tạo.

Các test auth dùng adapter/fixture để kiểm tra code; chúng không tự bật provider, gửi email production hoặc chứng minh console OAuth đã cấu hình xong. Cần kiểm tra bằng tài khoản thật ở mục 15.

## 13. GitHub Actions: deploy backend rồi frontend

### 13.1. Kiểm tra cấu hình workflow

1. Mở repository trên GitHub.
2. Vào **Settings → Environments**, kiểm tra environment `production`.
3. Vào **Settings → Secrets and variables → Actions**.
4. Kiểm tra các **Variables**:

| Variable | Ý nghĩa |
| --- | --- |
| `FLY_APP_NAME` | Tên Fly app backend hiện có |
| `VERCEL_ORG_ID` | Team/account ID Vercel |
| `VERCEL_PROJECT_ID` | Project ID của frontend |

5. Kiểm tra các **Secrets** ở repository hoặc environment `production`:

| Secret | Ý nghĩa |
| --- | --- |
| `FLY_API_TOKEN` | Deploy token cho app Fly tương ứng |
| `VERCEL_TOKEN` | Token có quyền deploy project Vercel tương ứng |

Giữ các giá trị đang hoạt động nếu workflow hiện đã deploy thành công. Firebase/Discord runtime secrets được cấu hình ở mục 9–10; hai token trong bảng này dùng để GitHub deploy.

### 13.2. Đưa bản code OAuth vào production

1. Trong Source Control của IDE, kiểm tra diff của task OAuth.
2. Stage các file mã nguồn, migration, test và tài liệu cần đưa lên; giữ các file `.env`, private key và token ngoài commit.
3. Commit và push nhánh đang làm việc theo quy trình của nhóm.
4. Tạo PR và merge vào `master` khi đã kiểm tra xong, hoặc dùng quy trình cập nhật `master` hiện tại của nhóm.
5. Mở tab **Actions → Verify and deploy**.
6. Theo dõi job `verify`, sau đó `backend`, rồi `client`.
7. Nếu chỉ thay đổi console/secrets/env hoặc cần deploy lại cả hai, chọn **Run workflow → branch master → Run workflow** sau khi code OAuth đã có trên `master`.
8. Nếu GitHub environment yêu cầu người duyệt deployment, hoàn tất bước đó trong GitHub.
9. Đọc log để chắc chắn hai job deploy thực sự chạy thành công; trạng thái `skipped` vì thiếu variables không chứng minh sản phẩm đã cập nhật.

Workflow hiện tại tự deploy phần code thay đổi khi cập nhật `master`; chạy thủ công trên `master` yêu cầu deploy cả frontend/backend. Tham chiếu: [workflow thực tế](../.github/workflows/deploy.yml).

`client/vercel.json` đang tắt Vercel Git deployment tự động. Repo dùng GitHub Actions để deploy sau khi test; không chỉ chờ Vercel tự build khi push Git.

### 13.3. Kiểm tra release backend

Trong log Fly/release, xác nhận migration thành công và app khởi động được. Có thể xem trạng thái bằng CLI trên máy đã đăng nhập Fly:

```powershell
fly status --app YOUR-APP
fly logs --app YOUR-APP
```

Thay `YOUR-APP` bằng tên backend thật. Mở `/ready` trên backend, ví dụ `https://<ten-app-hien-tai>.fly.dev/ready`; mong đợi HTTP `200`. `/ready` kiểm tra database, chưa chứng minh Google/Facebook/Discord đăng nhập được.

Nếu cần xem trạng thái migration trong image đã deploy, mở shell:

```powershell
fly ssh console --app YOUR-APP
```

Sau đó chạy **trong shell container**:

```sh
cd /app
npx prisma migrate status
```

Đây là kiểm tra trạng thái; đường deploy bình thường đã có release command chạy migration.

## 14. Sau deploy: đổi Firebase Email Action URL

Thực hiện sau khi frontend mới có trang xử lý email đã được deploy.

1. Mở Firebase → **Authentication → Templates**.
2. Chọn template email xác thực và bấm chỉnh sửa.
3. Chọn **Customize action URL**.
4. Điền:

```text
https://artkrypt.tech/verify-email
```

5. Lưu.
6. Kiểm tra tên người gửi và nội dung nhận diện sản phẩm.
7. Gửi một email mới từ luồng đăng ký/đăng nhập trên production để kiểm tra liên kết thực tế.

Firebase áp dụng custom action URL chung cho các template. Nếu project còn phục vụ ứng dụng khác, cần đối chiếu ảnh hưởng trước khi đổi. Trang trong repo xử lý các mode dùng cho task: `verifyEmail`, `signIn`, và chuyển tiếp `resetPassword` về trang đặt mật khẩu.

Không lấy một email cũ được gửi trước khi đổi cấu hình để kết luận cấu hình mới chưa có tác dụng. Tài liệu: [Firebase Customize account management emails](https://firebase.google.com/docs/auth/customize-auth-emails).

### Quota gửi email cần kiểm tra

Luồng ví/mạng xã hội mới dùng **Email Link**, khác loại email xác thực của đăng ký bằng mật khẩu. Theo [Firebase Authentication limits](https://firebase.google.com/docs/auth/limits) tại thời điểm soạn, Spark có hạn mức **5 email link/ngày**. Đọc hạn mức và gói thực tế của project trước khi thử nhiều tài khoản hoặc mở rộng cho người dùng thật. Việc thay đổi gói/billing cần do chủ dự án quyết định riêng.

## 15. Kiểm tra nghiệm thu trên `artkrypt.tech`

### 15.1. Xác nhận code mới đã được deploy

1. Mở `https://artkrypt.tech/login` và `/register`; kiểm tra bốn nút theo lưới 2×2.
2. Mở `https://artkrypt.tech/auth/discord/callback` trực tiếp, không thêm tham số. Kết quả mong đợi là chuyển về `/login?authError=discord_cancelled`, không phải `404`.
3. Mở `https://artkrypt.tech/api/openapi.json`; tìm `/api/auth/email/complete` và `/api/auth/discord/authorize`.
4. Nếu chưa đúng, kiểm tra production deployment/commit của frontend và backend trước khi tiếp tục sửa provider.

Không mở `GET /api/auth/email/complete` để thử thành công: đây là endpoint POST có kiểm tra token/ticket và được giao diện gọi trong luồng email.

### 15.2. Đăng ký email/mật khẩu

1. Dùng email bạn kiểm soát và chưa dùng cho bài thử này.
2. Mở `/register`, điền tên, email, mật khẩu và xác nhận điều khoản.
3. Hoàn tất đăng ký; kiểm tra hộp thư và spam.
4. Mở liên kết email mới nhất.
5. Kiểm tra website tự đăng nhập và về `/profile`.
6. Đăng nhập bằng email/mật khẩu vừa đăng ký.

### 15.3. Tài khoản mới qua Google, Facebook, Discord

Lặp lại từng phương thức bằng email thử nghiệm riêng để phân biệt tạo mới và liên kết:

1. Đăng xuất KRYPT trước mỗi bài thử.
2. Bấm nút nhà cung cấp.
3. Chọn đúng tài khoản và cho phép chia sẻ email.
4. Với tài khoản mới, kiểm tra website yêu cầu xác thực email.
5. Trước khi mở email, kiểm tra chưa truy cập được tính năng yêu cầu phiên KRYPT.
6. Mở email mới nhất, hoàn tất xác thực.
7. Kiểm tra tự đăng nhập và chuyển về `/profile`.
8. Đăng nhập lại bằng cùng nhà cung cấp; kiểm tra hồ sơ đúng và lần sau không tạo thêm tài khoản.

Facebook cần thử thêm tài khoản ngoài nhóm Meta app sau khi xuất bản; Discord cần email đã xác thực ở Discord.

### 15.4. Tạo tài khoản bằng ví

1. Dùng ví thử nghiệm chưa liên kết với hồ sơ khác.
2. Trong MetaMask, chọn Sepolia theo cấu hình production hiện tại.
3. Mở `/login`, bấm **Ví MetaMask**.
4. Cấp quyền kết nối và ký thông điệp đăng nhập khi được yêu cầu.
5. Nếu chưa có email cho ví, điền ô email xác thực và tiếp tục; giao diện có thể yêu cầu ký lại.
6. Mở email, hoàn tất xác thực và kiểm tra tự đăng nhập vào `/profile`.
7. Đăng nhập lại bằng ví; kiểm tra đúng hồ sơ.

Bài thử đăng nhập chỉ ký thông điệp, không cần gửi giao dịch mint/mua hoặc trả phí gas.

### 15.5. Email trùng tài khoản đã có

1. Đăng ký bằng email/mật khẩu, xác thực và đăng nhập một lần để có hồ sơ KRYPT.
2. Ghi lại `User.id` của hồ sơ bằng cách kiểm tra database ở mục 16.
3. Đăng xuất.
4. Dùng Google/Facebook/Discord có cùng email, hoặc dùng ví mới và nhập email đó.
5. Hoàn tất bước xác thực nếu luồng yêu cầu.
6. Đăng nhập lại, kiểm tra vẫn `User.id` cũ và vẫn giữ dữ liệu.
7. Thử lại cách đăng nhập email/mật khẩu ban đầu.

Với Facebook báo email thuộc credential khác, code giữ credential tạm trong **sessionStorage của tab ban đầu**, tối đa 30 phút. Để thử liên kết tự động đáng tin cậy, sao chép liên kết từ email và dán vào **đúng tab đang thực hiện đăng nhập Facebook**. Mở một tab mới hoặc thiết bị khác có thể không có credential tạm; email vẫn có thể xác thực, nhưng cần thử lại Facebook để hoàn tất liên kết.

Trường hợp ví đã có hồ sơ riêng từ trước và email thuộc một hồ sơ khác, code hiện trả xung đột để tránh tự gộp dữ liệu hai hồ sơ. Đây khác với ví mới chưa có tài khoản; cần xử lý hợp nhất riêng nếu gặp trường hợp đó.

### 15.6. Các tình huống bổ sung

- Đăng xuất rồi đăng nhập lại bằng từng phương thức đã liên kết.
- Đóng/hủy popup đăng nhập, kiểm tra thông báo và có thể thử lại.
- Hủy Discord consent, kiểm tra website quay lại đăng nhập.
- Dùng liên kết email đã sử dụng, kiểm tra không hoàn tất ticket lần hai.
- Với tài khoản ví/mạng xã hội mới, ticket ứng dụng hết hạn sau 30 phút. Hết hạn thì bắt đầu lại đăng nhập để lấy ticket mới; gửi lại email với ticket cũ không gia hạn ticket.
- Mở email trên thiết bị khác, nhập đúng email khi trang hỏi. Riêng Facebook credential tạm có giới hạn theo tab như đã nêu.
- Thử quên mật khẩu và mở liên kết đặt lại sau khi đổi Action URL chung của Firebase.
- Kiểm tra giao diện mobile không tràn ngang và đủ cả bốn nút.

## 16. Xem người dùng và liên kết trên Neon

1. Vào Neon project/branch/database production đã xác định ở mục 11.
2. Mở **Tables** để xem bảng `User`, hoặc **SQL Editor** để chạy truy vấn chỉ đọc.
3. Thay email mẫu bằng email thử nghiệm:

```sql
SELECT
  "id",
  "email",
  "emailVerifiedAt",
  "firebaseUid",
  "walletAddress",
  "walletLinkedAt",
  "accountStatus"
FROM "User"
WHERE "email" = 'email-thu-nghiem@example.com';
```

4. Xem alias Firebase/Discord gắn với cùng hồ sơ:

```sql
SELECT i."uid", i."userId", i."createdAt"
FROM "FirebaseIdentity" AS i
JOIN "User" AS u ON u."id" = i."userId"
WHERE u."email" = 'email-thu-nghiem@example.com';
```

5. Sau luồng liên kết, đối chiếu vẫn một hồ sơ `User` cho email đó và cùng ID đã ghi nhận. Không cần mỗi provider có một dòng alias riêng nếu Firebase đã dùng chung UID.
6. Trong Firebase → **Authentication → Users**, tìm cùng email để đối chiếu danh tính xác thực.

Google/Facebook provider nằm trong Firebase; Discord qua custom token có thêm liên kết ứng dụng. Neon không thay thế kho tài khoản Firebase, và Firebase không thay thế database hồ sơ KRYPT.

## 17. Lỗi thường gặp và nơi cần sửa

| Dấu hiệu | Kiểm tra và cách xử lý |
| --- | --- |
| Website chưa có bốn nút hoặc callback Discord `404` | Frontend production/commit chưa có code OAuth mới. Kiểm tra job `client` và deployment gắn domain. |
| API thiếu endpoint mới, `FirebaseIdentity` không tồn tại | Kiểm tra image backend, log release migration và đúng database Neon. |
| `auth/unauthorized-domain` | Thêm đúng hostname vào Firebase Authorized domains; kiểm tra project cấu hình trên Vercel. |
| `auth/operation-not-allowed` | Bật provider tương ứng; với luồng xác thực ví/social, kiểm tra thêm Email Link. |
| Google chỉ một số tài khoản thử được | Kiểm tra Google Auth Platform → Audience/Test users/Publishing và thông báo chính xác trên màn hình OAuth. |
| Facebook báo redirect không hợp lệ | Dùng redirect URI Firebase hiển thị, hiện là domain `firebaseapp.com/__/auth/handler`. |
| Facebook chỉ admin/tester đăng nhập được | Kiểm tra trạng thái xuất bản, quyền và yêu cầu review của Meta app. |
| Facebook yêu cầu liên kết lại sau xác thực | Credential đang ở sessionStorage tab cũ. Thử đúng tab hoặc bắt đầu lại luồng Facebook. |
| Nhà cung cấp không chia sẻ email | Cho phép quyền email hoặc dùng tài khoản có email khả dụng; code yêu cầu email để tạo/liên kết. |
| Discord chưa cấu hình | Kiểm tra hai secret Discord trên đúng Fly app và app đã nhận cấu hình mới. |
| Discord báo redirect không khớp | Đăng ký chính xác `https://artkrypt.tech/auth/discord/callback`; kiểm tra `CLIENT_URL`. |
| Discord không xác thực được email | Xác thực email trong Discord và chấp nhận scope email. |
| Discord bị hủy/hết hạn | Bắt đầu lại từ nút Discord trên website, cho phép cookie và dùng nhất quán hostname. |
| Firebase token bị từ chối | Kiểm tra frontend và Admin backend thuộc cùng Firebase project; kiểm tra credentials backend. |
| Email gửi về localhost/domain cũ | Kiểm tra Action URL trong Firebase và xác nhận dùng email mới gửi sau khi đổi cấu hình. |
| Quota/too-many-requests khi gửi email | Kiểm tra quota Email Link của gói Firebase và tần suất thử; không lặp gửi liên tục. |
| Liên kết email hết hạn/đã dùng | Bắt đầu lại luồng đăng nhập để cấp ticket mới, mở liên kết mới nhất. |
| Ký ví báo sai nguồn hoặc mạng | `CLIENT_URL` phải là `https://artkrypt.tech`, origin trình duyệt phải khớp và MetaMask chọn Sepolia. |
| Browser lỗi CORS | Kiểm tra `CLIENT_URL` trên Fly và domain thực tế, đồng thời giữ đúng origin API trên Vercel. |
| Sửa `.env` local mà production không đổi | Cập nhật Vercel Production env/Fly secrets; build/deploy lại dịch vụ tương ứng. |
| Actions xanh nhưng backend/client bị skipped | Kiểm tra GitHub variables, branch `master`, thay đổi đã merge và chạy workflow thủ công nếu chỉ thay cấu hình. |

Khi xem log hoặc gửi thông tin hỗ trợ, dùng mã lỗi, URL không chứa ticket và thời điểm xảy ra lỗi; giữ token, mã email, private key và database password ngoài ảnh chụp/log chia sẻ.

## 18. Checklist kết thúc task

- [ ] Firebase frontend/backend cùng project production.
- [ ] Domain `artkrypt.tech` đã được cho phép trong Firebase.
- [ ] Email/Password, Email Link, Google và Facebook đã bật đúng.
- [ ] Google support email và trạng thái đối tượng sử dụng đã phù hợp production.
- [ ] Meta app có callback Firebase đúng và đã đáp ứng điều kiện dùng cho người ngoài nhóm thử nghiệm.
- [ ] Discord app có callback website đúng và secrets đã nằm trên backend.
- [ ] Vercel Production env đúng; `BACKEND_API_URL` trỏ backend hiện tại.
- [ ] Fly có `CLIENT_URL=https://artkrypt.tech` và Firebase Admin credentials đúng.
- [ ] Backend đã deploy và migration `20261221000000_social_auth` thành công.
- [ ] Frontend mới đã deploy trên domain chính; hai job không bị bỏ qua.
- [ ] Firebase Action URL đã đổi sau deploy và email mới mở đúng website.
- [ ] Đã thử bốn phương thức bằng tài khoản thật.
- [ ] Đã thử tài khoản mới chưa xác thực không có phiên KRYPT.
- [ ] Xác thực email xong tự đăng nhập và vào `/profile`.
- [ ] Trùng email giữ nguyên hồ sơ cũ; mật khẩu ban đầu vẫn dùng được.
- [ ] Đã thử gửi lại email, liên kết đã dùng/hết hạn và luồng quên mật khẩu.
- [ ] Quota Email Link phù hợp số người dùng dự kiến.

Tài liệu này mô tả thao tác cần thực hiện; việc tạo file không tự thay đổi các console, secrets, database hoặc deployment production.

## 19. Tham chiếu trong repository

- [README frontend](../client/README.md)
- [README backend](../backend/README.md)
- [Quy trình triển khai tổng thể](../DEPLOYMENT.md)
- [Hướng dẫn deploy backend](../deploy/README.md)
- [GitHub Actions workflow](../.github/workflows/deploy.yml)
- [Fly release command và cấu hình runtime](../backend/fly.toml)
- [Migration liên kết danh tính](../backend/prisma/migrations/20261221000000_social_auth/migration.sql)
- [Firebase và social phía trình duyệt](../client/src/utils/firebaseAuth.js)
- [Trang xử lý email](../client/src/components/EmailVerificationForm.jsx)
- [Discord authorize/exchange phía backend](../backend/src/modules/auth/discord-auth.controller.ts)
- [Kiểm tra và liên kết tài khoản Firebase](../backend/src/modules/auth/firebase-auth.controller.ts)

