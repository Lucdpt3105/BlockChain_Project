# NSFW riêng trên Railway Free

Service stateless: chỉ suy luận NSFWJS, không có database, volume, cron, chatbot, polling hoặc lưu ảnh. Fly gửi RGB 224×224×3 (150.528 byte), Railway trả năm điểm phân loại. Quyết định PASSED/FLAGGED/BLOCKED và hồ sơ admin nằm ở Fly. Secret chỉ ở hai server.

## Railway

1. Tạo service từ repository, branch `master`, **Root Directory `/deploy/railway-nsfw`**. Railway dùng `Dockerfile` tại đây. Không dùng Dockerfile backend và không bật database/volume đi kèm.
2. Chọn **Free plan** trong Billing. Theo [Free plan hiện tại](https://docs.railway.com/pricing/free-plan), có 5 USD usage/tháng, giới hạn 512 MB RAM và 1 vCPU; hết credit thì service dừng. Hobby là gói trả phí. Sau Trial, kiểm tra lại plan và redeploy nếu dashboard yêu cầu.
3. Variables:

```dotenv
MODERATION_SHARED_SECRET=<random-secret-at-least-32-characters>
MODERATION_MODEL_NAME=MobileNetV2
```

Sinh secret ở máy riêng, ví dụ `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Không gửi secret vào chat hoặc commit. Dùng đúng cùng giá trị trên Fly. `PORT` được Railway cấp, app bind `0.0.0.0`.

4. Đặt một replica, bật Serverless/App Sleeping nếu có tùy chọn, giới hạn RAM 512 MB/CPU 1. Không tạo uptime pinger giữ máy thức. Service tự ngủ; lần upload đầu có thể phải chờ khởi động.
5. Generate Domain, đặt healthcheck path `/health`, timeout khởi động 60 giây. Healthcheck xác nhận HTTP process; model lazy-load khi kiểm duyệt đầu tiên. Healthcheck lúc deploy khác với một uptime monitor gọi liên tục.
6. Trước lần deploy Fly ở chế độ remote, hoàn tất deploy Railway, rồi đặt Fly secrets qua dashboard hoặc `fly secrets import --app YOUR-APP` từ nguồn riêng:

```dotenv
MODERATION_SERVICE_URL=https://YOUR-NSFW.up.railway.app/classify
MODERATION_SHARED_SECRET=<same-secret-as-railway>
```

`MODERATION_SERVICE_URL` là endpoint đầy đủ, bắt buộc HTTPS trên production. Không dùng domain private Railway vì Fly ở ngoài mạng Railway. Không cấu hình URL này trong frontend.

`backend/fly.toml` đã đặt `MODERATION_PROVIDER=remote`, model MobileNetV2 và timeout 60 giây. Thiếu URL/secret thì backend dừng khởi động với lỗi cấu hình, tránh vô tình chạy model local trên Fly. Service lỗi, timeout, hết quota, trả sai model hoặc sai điểm đều dẫn đến FAILED; không đăng ảnh và không fallback suy luận local.

## Kiểm tra local

```powershell
cd deploy/railway-nsfw
npm ci
npm test
$env:MODERATION_SHARED_SECRET = '<local-test-secret-at-least-32-characters>'
npm start
```

Ở terminal khác, sau khi build backend, đặt `MODERATION_PROVIDER=remote`, `MODERATION_MODEL_NAME=MobileNetV2`, `MODERATION_SERVICE_URL=http://127.0.0.1:8080/classify`, cùng secret rồi chạy `node deploy/profile-moderation.cjs` từ repository root. HTTP chỉ được chấp nhận cho loopback ngoài production. Để thử upload end-to-end, dùng backend local với các biến này. Local thông thường vẫn mặc định provider local và model Mid.

Tests độc lập database: `cd backend; npm run build; node --test scripts/test-moderation-remote.cjs ../deploy/railway-nsfw/test.cjs`. Bộ này kiểm tra auth, kích thước payload, quá tải, xử lý lỗi, timeout, dữ liệu model sai, hồi phục và việc backend không nạp TensorFlow ở remote mode. Không phải phép đo độ chính xác model.

CI build/test cả service này. Deploy Railway kết nối repository qua dashboard riêng; GitHub workflow hiện chỉ triển khai Fly/Vercel. Bật chế độ đợi CI trong Railway nếu dashboard hỗ trợ; rollback khi test/deploy lỗi. ModelName phải khớp giữa Railway và Fly.

Đã thử model trong Linux với `docker run --rm --memory=512m --cpus=1 artmarket-nsfw:local node smoke.cjs`: ba lượt thành công, đỉnh RSS khoảng 186 MiB, lần đầu 3,9 giây, lần sau 1,3–1,5 giây. Build image trước bằng `docker build -t artmarket-nsfw:local deploy/railway-nsfw` từ repository root. CI thực hiện cùng bài thử để bắt lỗi nạp model vượt RAM. Classifier dùng dynamic import cho model đã chọn; cách nạp CommonJS cũ có thể tốn bộ nhớ lớn khi đọc weight bundle và đã được thay thế.

## Chi phí

Railway tính RAM/CPU theo thời gian service thức: [giá usage](https://docs.railway.com/pricing). Thời gian chờ ngủ cũng tiêu credit. Không thể suy ra số ảnh miễn phí chỉ từ thời gian inference. Theo dõi Usage thực tế; không tự nâng plan khi quota hết.

Fly outbound mỗi ảnh cho NSFW là khoảng 147 KiB, tương đương khoảng 0,14 GiB/1.000 ảnh, chưa tính TLS/HTTP. Ví dụ ở mức 0,04 USD/GB thì khoảng 0,006 USD/1.000 ảnh cho payload; các traffic khác vẫn tính riêng.
