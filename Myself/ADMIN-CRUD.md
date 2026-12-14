# Admin CRUD — ArtMarket

Ngày cập nhật: 14/12/2026.

## Luồng sử dụng

1. Đăng ký tài khoản bằng luồng hiện có. Cấp ADMIN cho tài khoản đó bằng `backend/scripts/admin-grant.cjs` theo README, rồi đăng nhập lại.
2. Vào `/admin`: xem số tác phẩm, tài khoản, danh mục, bộ sưu tập; số tài khoản khóa và tác phẩm lưu trữ.
3. Chọn một nhóm ở thanh điều hướng. Có tìm kiếm, phân trang 12 dòng, xem chi tiết, tạo và chỉnh sửa. Tài khoản và tác phẩm có bộ lọc trạng thái.
4. Khi xóa/khóa/lưu trữ, hộp xác nhận giải thích tác động. Thao tác thất bại giữ hộp thoại và hiển thị lỗi; thành công tải lại dữ liệu.

Giao diện dùng Tailwind CSS và source component từ registry **shadcn/ui new-york** tương thích Tailwind 3: Button, Input, Textarea, Label, Badge, Card, Table, Dialog và AlertDialog. Cấu hình ở `client/components.json`, component ở `client/src/components/ui`, theme admin ở `client/app/admin/admin-theme.css`. Dialog dùng Radix để quản lý focus, bàn phím và nội dung nền. Nguồn: [shadcn/ui installation](https://ui.shadcn.com/docs/installation/manual), [Dialog](https://ui.shadcn.com/docs/components/radix/dialog).

## Quy tắc dữ liệu

- **Category:** tạo/sửa tên, slug, mô tả; xóa thật. Xóa danh mục đặt `categoryId` của tác phẩm liên quan về `null`.
- **Collection:** tạo dưới tài khoản admin hiện tại; đọc/sửa/xóa bộ sưu tập của mọi thành viên. Xóa đặt `collectionId` về `null`, không xóa tác phẩm. Trong form sửa tác phẩm, chỉ gán được bộ sưu tập thuộc tác giả của tác phẩm.
- **Artwork:** tạo qua upload ảnh thực tế và pipeline Sharp/storage hiện có; cần admin đã liên kết ví. Bản ghi ở trạng thái PENDING, chưa mint. Sửa tên, mô tả hiển thị trên website, danh mục và bộ sưu tập; không sửa token, tác giả, chủ sở hữu, giá blockchain, metadata IPFS hay trạng thái blockchain qua API admin. Tên/mô tả được biên tập trên website có thể khác metadata NFT ban đầu.
- **Delete Artwork:** lưu trữ mềm bằng `archivedAt`. Ẩn khỏi marketplace, gallery, trang chi tiết công khai, hồ sơ nghệ sĩ và nội dung/ảnh bìa bộ sưu tập. Admin vẫn xem và khôi phục được. Khu vực riêng `/artworks/mine` giữ dữ liệu để chủ sở hữu quản lý tài sản; đồng bộ chain không xóa trạng thái lưu trữ. Lưu trữ không burn NFT hoặc hủy niêm yết trên chain.
- **User:** admin tạo tài khoản bằng tên và địa chỉ ví; chủ ví đăng nhập bằng chữ ký MetaMask rồi có thể liên kết email. Tài khoản Firebase/email đã đăng ký cũng được quản lý trong bảng tài khoản. Admin sửa tên, bio, quyền USER/ADMIN và trạng thái; API không cho thay email, ví, UID Firebase hay mật khẩu để tránh chiếm danh tính.
- **Delete User:** khóa mềm bằng `accountStatus = DISABLED`, có mở khóa. Không xóa tài khoản Firebase bên ngoài hay lịch sử tài sản/giao dịch.
- Thay đổi quyền/trạng thái tăng `authVersion` và thu hồi refresh token. Backend kiểm tra trạng thái, quyền hiện tại và phiên bản token trên mỗi request; mở khóa không làm token cũ dùng lại được. Người dùng phải đăng nhập lại.
- Không tự khóa/tự hạ quyền. Giao dịch quản lý tài khoản khóa tuần tự ở PostgreSQL để bảo vệ admin hoạt động cuối cùng, kể cả hai quản trị viên thao tác đồng thời.

Artwork và User dùng Delete mềm. Việc giảng viên chấp nhận Delete mềm cho rubric vẫn cần xác nhận; không ghi thành xóa tài sản blockchain hay xóa vĩnh viễn tài khoản.

## Bảng endpoint

Tất cả endpoint dưới đây yêu cầu `Authorization: Bearer <access-token>`, tài khoản ACTIVE và vai trò ADMIN. Request trái quyền trả `403`; thiếu/hết hiệu lực token trả `401`. API quản trị trả `Cache-Control: no-store` và chỉ chọn các trường tài khoản cần hiển thị.

| Entity | Create | Read | Update | Delete |
| --- | --- | --- | --- | --- |
| Artwork | `POST /api/admin/artworks` (multipart: image, title, description, price), `201` | `GET /api/admin/artworks`, `GET /api/admin/artworks/:id`, `200` | `PATCH /api/admin/artworks/:id`, `200` | `DELETE /api/admin/artworks/:id`, `204`, lưu trữ mềm |
| Category | `POST /api/admin/categories`, `201` | `GET /api/admin/categories`, `GET /api/admin/categories/:id`, `200` | `PUT /api/admin/categories/:id`, `200` | `DELETE /api/admin/categories/:id`, `204` |
| Collection | `POST /api/admin/collections`, `201` | `GET /api/admin/collections`, `GET /api/admin/collections/:id`, `200` | `PUT /api/admin/collections/:id`, `200` | `DELETE /api/admin/collections/:id`, `204` |
| User | `POST /api/admin/users`, `201` | `GET /api/admin/users`, `GET /api/admin/users/:id`, `200` | `PATCH /api/admin/users/:id`, `200` | `DELETE /api/admin/users/:id`, `204`, vô hiệu hóa |

Endpoint bổ sung:

- `GET /api/admin/overview`: thống kê, `200`.
- `POST /api/admin/artworks/:id/restore`: khôi phục tác phẩm, `200`.
- `PATCH /api/admin/users/:id` với `{ "accountStatus": "ACTIVE" }`: mở khóa, `200`.

Query danh sách: `page` (số nguyên 1–10000), `limit` (1–50, mặc định 12), `search` (tối đa 100 ký tự). User thêm `status=all|ACTIVE|DISABLED|ADMIN|USER`; Artwork thêm `status=all|visible|archived`. `visible` nghĩa là chưa lưu trữ, bao gồm bản ghi chưa mint. Kết quả gồm `rows`, `total`, `page`, `limit`, `pages`. Đọc chi tiết trả `record`.

Payload:

- Category: `name` 2–80 ký tự, `slug` 2–80 ký tự (`chu-thuong-so`), `description` tối đa 500.
- Collection: `name` 3–80, `description` tối đa 500.
- Create User: `username` 3–40, `walletAddress` địa chỉ Ethereum khác zero address, `role` USER/ADMIN (mặc định USER).
- Update User: ít nhất một trong `username`, `bio` tối đa 250, `role`, `accountStatus` ACTIVE/DISABLED.
- Update Artwork: ít nhất một trong `title` 1–120, `description` tối đa 2000, `categoryId`, `collectionId`; ID quan hệ có thể `null` để gỡ liên kết.

Mã lỗi: `400` dữ liệu/bộ lọc không hợp lệ; `404` không có bản ghi; `409` trùng slug/ví/tên bộ sưu tập, xung đột quan hệ hoặc quy tắc bảo vệ admin; `500` lỗi xử lý. Upload dùng mã lỗi hiện có `422` cho ảnh không xử lý được, `503` khi storage không khả dụng.

## Migration và cấp quyền

Migration mới: `backend/prisma/migrations/20261214_admin_management/migration.sql` thêm `User.authVersion`, `Artwork.archivedAt` và index lưu trữ. Local dùng quy trình `db push` trong README; môi trường đang quản lý bằng Prisma migrations áp dụng bằng quy trình migration của môi trường đó.

Script `npm run admin:grant -- --local --email "..."` hoặc `--wallet "..."` hoặc `--id "..."` chỉ nâng quyền một tài khoản ACTIVE đã tồn tại. Bỏ `--local` để đọc DATABASE_URL từ môi trường cấu hình. Script không tạo mật khẩu mặc định và không tự chọn tài khoản. Cấp quyền làm phiên cũ hết hiệu lực.

Sau khi thay đổi schema hoặc build backend, khởi động lại tiến trình backend đang chạy. Trên Windows nên dừng backend trước `prisma generate` để tránh khóa DLL Prisma.

## Kiểm thử đã chạy

- `cd client; npm run build`: production build thành công, có `/admin` và `/admin/[section]`.
- `cd backend; npm run test:admin`: build TypeScript và 11 bài kiểm thử API bằng Node test runner; bài trình duyệt được bỏ qua mặc định.
- Đã chạy thêm Playwright trên Microsoft Edge, desktop 1440px và mobile 390px: tổng cộng **12/12 bài qua**, gồm CRUD Category qua UI, tạo/khóa/mở khóa User, tìm kiếm không có kết quả, form sửa Artwork, điều hướng Collection, chặn khách/USER và kiểm tra tràn ngang/modal.
- API tests kiểm tra CRUD bốn entity, các trường bị cấm, tài khoản/slug trùng, quyền chủ sở hữu Collection, ảnh upload thực tế, tác phẩm lưu trữ biến mất khỏi các trang công khai nhưng giữ lịch sử, token cũ sau mở khóa và admin đổi quyền đồng thời.
- Bộ test tạo schema PostgreSQL và thư mục upload tạm riêng, rồi dọn sau khi chạy. Cần container local `art_marketplace_postgres`; không cần Firebase hay giao dịch blockchain thật để chạy bộ test admin này.

Chạy lại kiểm thử UI (PowerShell, sau khi đã build client):

```powershell
cd backend
$env:ADMIN_UI_CHECK = "1"
$env:PLAYWRIGHT_CHANNEL = "msedge"
npm run test:admin
```

Nếu dùng Chromium của Playwright, cài bằng `cd client; npx playwright install chromium`, rồi bỏ biến `PLAYWRIGHT_CHANNEL`. Test tự chạy Next.js trên cổng tạm và trỏ request trình duyệt sang API test. Ảnh kiểm tra nằm ở `client/artifacts/admin-desktop.png` và `client/artifacts/admin-mobile.png` (không commit).

Chưa chạy lại toàn bộ bài integration mint/list/buy có chain và Firebase của dự án. Các test admin không thay thế kiểm thử giao dịch blockchain hoặc xác nhận rubric.
