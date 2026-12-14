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

## 4. Firebase cho tài khoản email

Bỏ qua phần này nếu chỉ kiểm tra luồng ví. Để dùng luồng email đầy đủ:

1. Trong Firebase Console, tạo/chọn dự án và đăng ký ứng dụng Web.
2. Bật phương thức **Email/Password** trong Authentication.
3. Kiểm tra mục Authorized domains cho hostname local thực tế và tên miền triển khai. Nếu Firebase không cho phép hostname đang dùng, chọn hostname được hỗ trợ rồi cập nhật đồng bộ URL client/backend.
4. Điền cấu hình Web vào `client/.env.local`: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`.
5. Cấu hình Firebase Admin cùng dự án ở backend theo [README backend](../backend/README.md#6-firebase-và-ai-tùy-chọn).
6. Khởi động lại client/backend, đăng ký rồi kiểm tra email xác thực, kể cả thư rác.

Biến `NEXT_PUBLIC_*` được đưa vào mã trình duyệt: **không đặt private key hay bí mật server vào đó**. Service account/private key Firebase chỉ đặt ở backend. Cấu hình Web không thay thế việc cấu hình bảo mật Firebase.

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
