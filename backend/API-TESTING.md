# Kiểm thử API KRYPT

## Mở Swagger

Sau khi cấu hình `backend/.env` và chạy migration theo README của dự án:

```powershell
cd backend
npm ci
npx prisma generate
npm run dev
```

- Giao diện: <http://localhost:4000/api/docs/>
- OpenAPI JSON (có thể import vào Postman): <http://localhost:4000/api/openapi.json>
- Nếu dùng `npm run dev:local`, cổng mặc định là **4002**. Lệnh này cần backend đã build và PostgreSQL local như hướng dẫn README.
- Swagger dùng cùng backend đang mở, không trỏ cố định vào production. Các tài nguyên JS/CSS được phục vụ từ backend.

Tài liệu hiện mô tả **25 thao tác chính** thuộc System, Auth, Users, Artworks, Collections, Assistant và Admin. Các route social, kiểm duyệt và ghi nhận giao dịch blockchain chưa được mô tả hết.

## Demo trực tiếp trước giảng viên

1. Mở `GET /health` → **Try it out** → **Execute**: kỳ vọng `200`, `status: ok`.
2. Gọi `GET /ready`: `200` khi kết nối PostgreSQL thật thành công; `503` khi chưa kết nối được.
3. Gọi `GET /api/collections` với `page=1`, `limit=12`: kiểm tra dữ liệu và phân trang.
4. Khi chưa Authorize, gọi `GET /api/collections/mine`: kỳ vọng `401`.
5. Đăng nhập trên web bằng tài khoản thử nghiệm. Trong DevTools → Network, lấy **access token của chính phiên mình** từ header `Authorization` của request gửi tới backend hoặc phản hồi đăng nhập. Next.js có thể giữ phiên trong cookie HttpOnly nên không cần tìm token trong localStorage. Nhấn **Authorize**, chỉ dán JWT, bỏ tiền tố `Bearer `. Swagger không lưu token qua lần tải lại trang.
6. `POST /api/collections` với `{"name":"Demo báo cáo","description":"Dữ liệu thử nghiệm"}`: kỳ vọng `201`. Sao chép `collection.id` từ response.
7. `GET /api/collections/{id}` và `PUT /api/collections/{id}` để xem và đổi tên: kỳ vọng `200`. Gửi tên một ký tự hoặc body cập nhật rỗng: kỳ vọng `400`.
8. Đăng nhập bằng tài khoản thử nghiệm thứ hai rồi Authorize JWT của tài khoản đó. Sửa hoặc xóa bộ của tài khoản đầu: kỳ vọng `403` (tài khoản thứ hai phải là USER thường).
9. Authorize lại tài khoản tạo bộ, `DELETE /api/collections/{id}`: kỳ vọng `204`, response rỗng; xem lại bộ: `404`. Tác phẩm/NFT không bị xóa.
10. `GET /api/assistant/quota` để xem lượt còn lại. Gọi `/chat` sẽ dùng lượt thật và cần cấu hình nhà cung cấp AI; giới hạn là 3 lượt trong 24 giờ, hết lượt trả `429`. Kiểm thử tự động bên dưới giả lập nhà cung cấp để không phát sinh lời gọi AI thật.

Chụp Swagger gồm request, HTTP status và response vào báo cáo. Dùng database/tài khoản thử nghiệm cho các thao tác tạo, sửa, xóa; không đưa token vào ảnh báo cáo.

## Kiểm thử tự động

```powershell
cd backend
npm ci
npx prisma generate
npm run test:api
```

Lệnh build TypeScript rồi chạy các bài kiểm thử bằng **Node.js test runner** theo quy ước sẵn có của repo:

| Bộ kiểm thử | Nội dung |
| --- | --- |
| `scripts/test-api.cjs` | HTTP thật trên cổng ngẫu nhiên: health, readiness 200/503, OpenAPI hợp lệ và route có đăng ký, Swagger assets/CSP, route riêng tư trả 401, Firebase input sai trả 400, route lạ trả 404 |
| `scripts/test-collections.cjs` | CRUD, xác thực/phân quyền tác giả, tên trùng, thêm/gỡ tác phẩm, bảo toàn NFT đã bán, upload và chuyển đổi ảnh |
| `scripts/test-assistant.cjs` | Cấu trúc request/response Groq, câu hỏi thông thường và nội dung nhạy cảm |
| `scripts/test-assistant-quota.cjs` | Quota 3 lượt, cửa sổ 24 giờ, hoàn lượt khi lỗi và các yêu cầu đồng thời |

Các bài này dùng router/controller/middleware thật; thay I/O database, blockchain, IPFS và AI bằng adapter/mock theo từng bộ. Chúng **không chứng minh** kết nối PostgreSQL, Pinata, Firebase hay giao dịch blockchain thật thành công. Thực hiện demo thủ công bên trên với các dịch vụ local đã cấu hình để có bằng chứng tích hợp thực tế.

CI `Verify and deploy` chạy cùng các file kiểm thử trước khi deploy. PDF môn học gợi ý Jest/Vitest hoặc E2E; repo hiện dùng Node test runner, không ghi nhận đây là bài Jest/Vitest để xin điểm cộng theo đúng tên công cụ.

Kiểm thử trình duyệt bằng Playwright (cần `npm ci` và `npx playwright install chromium` trong `client` trước):

```powershell
cd backend
npm run test:api:ui
```

Bài này mở Swagger trên cổng ngẫu nhiên, bấm **Try it out → Execute**, xác nhận HTTP `200`, response `status: ok` và không có lỗi JavaScript. Đây là E2E cơ bản của giao diện tài liệu API, chưa phải E2E toàn bộ nghiệp vụ marketplace.

## Kiểm thử với PostgreSQL thật

```powershell
cd backend
npm run test:api:postgres
```

Mặc định lệnh dùng container PostgreSQL local `art_marketplace_postgres` đang chạy. Có thể truyền `DATABASE_URL` riêng nhưng chỉ chấp nhận địa chỉ loopback. Bài kiểm thử tạo schema ngẫu nhiên `api_test_<uuid>`, chạy toàn bộ migration, tạo hai tài khoản thử rồi kiểm tra readiness, tạo/đọc/sửa/xóa bộ sưu tập, phân quyền `403`, validation `400` và giữ lại tác phẩm sau khi xóa bộ. Schema thử được xóa trong `finally`; không sửa dữ liệu của schema `public`. JWT chỉ được tạo cho tài khoản thử trong schema riêng, không kiểm thử luồng đăng nhập Firebase/ví thật.

Tham khảo cấu hình Swagger UI: <https://swagger.io/docs/open-source-tools/swagger-ui/usage/configuration/>.
