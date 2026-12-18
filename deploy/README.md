# Deploy ArtMarket: Fly API + Railway NSFW

Cấu hình dành cho demo ít người dùng, mục tiêu Fly dưới 5 USD/tháng trước thuế. [Dự toán](BUDGET.md) không phải trần hóa đơn tự động.

## Chia dịch vụ

| Phần | Nơi chạy | Ghi chú |
| --- | --- | --- |
| Express, Firebase auth, xác minh blockchain, listener | Fly | Một Machine shared CPU 1x, 512 MB, `iad`, chạy liên tục |
| NSFWJS MobileNetV2 | Railway Free | Một service, tối đa 512 MB, ngủ khi rảnh, không volume |
| SHA-256, pHash, quyết định kiểm duyệt và hồ sơ admin | Fly | Gắn kết quả với file gốc; không chuyển quyền duyệt cho trình duyệt |
| PostgreSQL | Neon Free | Giữ trong quota, chọn region gần Fly |
| Ảnh/metadata | Pinata Free | Không dùng Fly làm kho ảnh công khai |
| Next.js | Vercel Hobby | Trong điều kiện/hạn mức dự án cá nhân |
| Chat | Groq Free tùy chọn | Không deploy `ai_service` hoặc LLM local |

NSFW là phần được chuyển sang Railway để giảm CPU và đỉnh RAM của Fly. Không đưa database, listener hoặc cron lên Railway Free vì tác vụ thường trực sẽ tiêu credit trong lúc dịch vụ thức. Ảnh bằng chứng riêng vẫn ở volume Fly để giữ cơ chế kiểm duyệt hiện có.

## Thứ tự triển khai

1. Deploy service NSFW theo [`railway-nsfw/README.md`](railway-nsfw/README.md). Chọn đúng **Free**, không phải Hobby trả phí; tạo HTTPS domain và secret riêng.
2. Chuẩn bị database và Fly secrets theo [`../DEPLOYMENT.md`](../DEPLOYMENT.md), bổ sung `MODERATION_SERVICE_URL` và `MODERATION_SHARED_SECRET`. URL đầy đủ kết thúc `/classify`, secret giống Railway.
3. Tạo đúng một volume 1 GB ở `iad`, không tạo IPv4 riêng, static egress IP, Managed Postgres hoặc máy HA.
4. Từ thư mục gốc, sau khi app/volume/secrets sẵn sàng:

```powershell
.\deploy\deploy-backend.ps1 -AppName YOUR-APP
```

Script và CI dùng [`../backend/fly.toml`](../backend/fly.toml), Docker build context `backend`, `--ha=false`, strategy `immediate`. Cập nhật có gián đoạn ngắn; release Machine cho migration có usage riêng. `--ha=false` không xóa máy đã tồn tại: kiểm tra `fly machine list --app YOUR-APP` cùng volumes/IP trong dashboard. Không tự di chuyển app cũ từ `sin` sang `iad`: backup và lập kế hoạch chuyển volume trước.

## Kiểm duyệt qua Railway

Fly kiểm tra và chuyển ảnh sang RGB 224×224×3 trước khi gửi HTTPS: mỗi lần khoảng **147 KiB**, thay vì gửi file gốc tối đa 25 MB. Railway trả năm điểm cùng model/version; Fly xác thực dữ liệu rồi áp dụng ngưỡng hiện tại. NSFWJS không thu phí mỗi ảnh và không xác minh tuổi người trong ảnh.

Fly dùng `MODERATION_PROVIDER=remote`, `MODERATION_MODEL_NAME=MobileNetV2`, một lượt kiểm duyệt đồng thời, timeout 60 giây để có thời gian đánh thức Railway. Không nạp TensorFlow/model trên Fly ở chế độ này. Thiếu URL/secret thì dừng khởi động; Railway lỗi, hết quota, quá tải hoặc trả sai dữ liệu thì ảnh không được đăng và người dùng cần thử lại. Không tự fallback suy luận local hoặc nâng gói.

Local vẫn mặc định `local` + MobileNetV2Mid. [`profile-moderation.cjs`](profile-moderation.cjs) dùng được với provider đã cấu hình; xem cách thử remote trong hướng dẫn Railway. Model có thể nhận diện nhầm, nhất là ảnh nghệ thuật: giữ admin xem xét và cần đánh giá chất lượng trên bộ ảnh phù hợp.

## RAM và kiểm tra sau deploy

Giữ **512 MB** trên Fly để có dư cho Express/Firebase/Prisma, xử lý ảnh và process Python pHash. Chuyển NSFW đi không tự giảm tiền Machine nếu RAM được cấp vẫn như cũ. Chỉ cân nhắc 256 MB sau khi đo RAM với upload lớn và tác vụ đồng thời; không tự scale máy hoặc tăng RAM vượt ngân sách.

Kiểm tra `/ready`, đăng nhập, upload ảnh, kiểm duyệt/admin, mint và listener. `/ready` kiểm tra database; `/health` Railway chỉ kiểm tra HTTP process. Phải upload thật để xác nhận luồng NSFW, theo dõi RAM/OOM/timeout và Usage hai bên. Không dùng pinger giữ Railway thức.

Đã kiểm tra: build backend và hai Docker image; 21 test qua (verification/admin, adapter remote, service và model thật), 2 test browser bỏ qua. Container NSFW Linux chạy ba lượt ảnh tổng hợp trong giới hạn **512 MB/1 CPU**, đỉnh RSS khoảng **186 MiB**; lượt đầu khoảng 3,9 giây, các lượt sau 1,3–1,5 giây. CI có bài kiểm tra container với cùng giới hạn. Đây chưa phải benchmark độ chính xác hoặc tải cloud thực tế; chưa chứng minh Fly có thể giảm xuống 256 MB.

Việc thêm các file này chưa tạo app, chuyển dữ liệu hoặc triển khai tài nguyên cloud.
