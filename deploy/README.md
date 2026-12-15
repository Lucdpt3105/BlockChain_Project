# Deploy ArtMarket với ngân sách dưới 5 USD/tháng

Thư mục này là điểm bắt đầu triển khai. Cấu hình build/runtime dùng chung với CI nằm ở [`../backend/fly.toml`](../backend/fly.toml), [`../backend/Dockerfile`](../backend/Dockerfile) và [`../client/vercel.json`](../client/vercel.json). Hướng dẫn database, secrets, Firebase, Vercel và GitHub Actions ở [`../DEPLOYMENT.md`](../DEPLOYMENT.md).

## Phương án chọn

- Fly: đúng **1 Machine**, shared CPU 1x, **512 MB**, region **Ashburn (`iad`)**, volume **1 GB**; chạy liên tục để blockchain listener hoạt động.
- Kiểm duyệt ảnh ở backend: **NSFWJS 4.4.0 / MobileNetV2**, CPU, một lượt suy luận tại một thời điểm. Không cần GPU, API trả phí hoặc `ai_service`.
- PostgreSQL: Neon Free, chọn region gần backend. Frontend: Vercel Hobby cho dự án cá nhân phù hợp điều khoản. Ảnh/metadata: Pinata Free. AI chat: Groq Free trong hạn mức tài khoản; đây là chức năng riêng với kiểm duyệt ảnh.
- Dùng shared IPv4/IPv6 mặc định. Không tạo dedicated IPv4, static egress IP hoặc Fly Managed Postgres trong ngân sách này.

## Thao tác

1. Chuẩn bị database mới và secrets theo `DEPLOYMENT.md`.
2. Chạy các lệnh tạo tài nguyên trong hướng dẫn đó, với volume ở **`iad`**.
3. Tại thư mục gốc repository, chạy:

```powershell
.\deploy\deploy-backend.ps1 -AppName YOUR-APP
```

Script dùng build context `backend`, tắt tạo máy HA tự động và dùng strategy `immediate`: có gián đoạn ngắn khi cập nhật để tránh chạy hai máy API đồng thời. Release Machine chạy migration vẫn có thể phát sinh phí ngắn hạn. `--ha=false` không xóa máy đã tồn tại: kiểm tra `fly machine list --app YOUR-APP` và volume trong dashboard. App đang có dữ liệu ở `sin` cần kế hoạch backup/chuyển volume trước khi đổi region; cấu hình này dành cho lần deploy mới.

Sau deploy, kiểm tra `/ready`, đăng nhập, upload ảnh, hồ sơ admin và blockchain. `/ready` chưa kiểm tra model; phải upload ảnh thật và theo dõi `fly logs` cùng RAM trên dashboard. Chưa có tài nguyên cloud nào được tạo bởi việc thêm các file này.

## Model nhận diện nội dung 18+

NSFWJS là phần mềm MIT và không thu phí mỗi ảnh. Năm nhãn gồm Drawing, Neutral, Sexy, Hentai, Porn; đây là phân loại nội dung ảnh, không xác minh tuổi người trong ảnh. MobileNetV2 nhẹ hơn bản Mid, có đánh đổi chất lượng dự đoán: cần đánh giá bằng ảnh phù hợp với marketplace nghệ thuật trước khi dùng rộng rãi. Giữ nguyên ngưỡng kiểm duyệt, xử lý lỗi chặn đăng ảnh và cơ chế admin xem xét hiện có.

`MODERATION_MODEL_NAME=MobileNetV2` chọn bản tiết kiệm trên Fly. Không đặt biến này thì local vẫn dùng `MobileNetV2Mid`. Backend chỉ nạp definition của model đã chọn qua `nsfwjs/core`.

Đo nhanh model trên máy local sau khi build backend:

```powershell
cd backend
npm run build
cd ..
$env:MODERATION_MODEL_NAME = 'MobileNetV2'
node --max-old-space-size=256 deploy/profile-moderation.cjs
Remove-Item Env:MODERATION_MODEL_NAME
```

Ảnh tổng hợp 1024×1024, 3 lượt trên Windows/Node 23.11.1: tất cả trả `PASSED`, đỉnh RSS khoảng **173 MiB**, lần đầu khoảng **2,9 giây**, các lần sau **1,1 giây**. Đây chỉ là số đo module kiểm duyệt, chưa gồm Express/Firebase/Prisma/listener, process Python pHash hoặc tải đồng thời; không chứng minh toàn backend vừa 512 MB trên Linux. Không phải phép đo độ chính xác. Script không dùng database, không gọi dịch vụ AI trả phí.

Nếu có OOM/timeout khi kiểm tra trên Fly: dừng triển khai rộng để đo và tối ưu tiếp. Không tự nâng lên 1 GB chạy 24/7 vì vượt ngân sách; không chuyển quyền quyết định kiểm duyệt sang trình duyệt. Ảnh lớn có thể tốn RAM nhiều hơn ảnh thử; giới hạn một inference không giới hạn toàn bộ tác vụ upload/pHash khác.

Chi tiết chi phí và điều kiện free tier: [`BUDGET.md`](BUDGET.md).

## Trạng thái kiểm tra khi chuẩn bị cấu hình

Build TypeScript, kiểm tra cú pháp script PowerShell/Node và parse Fly TOML đều thành công. Cả MobileNetV2 lẫn mặc định MobileNetV2Mid chạy được ba lượt ảnh tổng hợp sau thay đổi cách nạp model. Bộ test `test-verification.cjs`/`test-admin.cjs` chưa chạy được vì Docker PostgreSQL local không hoạt động; cần chạy lại khi Docker sẵn sàng. Chưa kiểm thử container Linux hoặc tải toàn hệ thống trên Fly.
