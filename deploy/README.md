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

## Dữ liệu trưng bày mẫu và cấp admin

Sau khi deploy image mới và migration thành công, mở shell của backend bằng `fly ssh console --app YOUR-APP`. Trong thư mục `/app`, chạy:

```sh
npm run seed:exhibition
```

Mặc định tạo 24 tác phẩm trưng bày (`DRAFT`, giá 0, không có token), tối đa 6 hồ sơ mẫu và 6 bộ sưu tập theo chủ đề. Có thể đổi số lượng: `SEED_EXHIBITION_ARTWORKS=48 npm run seed:exhibition` (1–200). Script dùng `DATABASE_URL` và Pinata credentials của backend; ảnh gốc, thumbnail và metadata được pin lên IPFS, có sử dụng quota Pinata. Không cần ví, ETH hay RPC. Không dùng `seed:local` trên production.

Chạy lại sẽ bỏ qua ID mẫu đã có, giữ nguyên chỉnh sửa và trạng thái lưu trữ của admin; tăng số lượng sẽ bổ sung phần còn thiếu. Nếu lỗi giữa chừng, sửa cấu hình rồi chạy lại. File đã pin trước khi lỗi có thể còn trên Pinata dù chưa có bản ghi database. Script chỉ thêm dữ liệu mẫu, không xóa dữ liệu hiện có.

Hồ sơ mẫu không có thông tin đăng nhập hay quyền admin. Avatar là ảnh chụp chân dung nghệ sĩ lịch sử thuộc public domain, lấy từ Wikimedia Commons; bio ghi rõ nhân vật, tác giả ảnh và nguồn. Tác phẩm dùng tranh thật từ bộ sưu tập [CC0 của Cleveland Museum of Art](https://www.clevelandart.org/open-access), giữ tên tranh và tác giả gốc. Mô tả và metadata ghi nguồn, giấy phép và nêu rõ tài khoản demo không phải tác giả. Script lập dấu vân tay chống trùng, không tạo hồ sơ kiểm duyệt giả hoặc kết quả NSFW. Có thể quản lý và lưu trữ tác phẩm mẫu trong `/admin`.

Danh sách 200 tranh và 6 chân dung được cố định trong `backend/src/seed/sources.json`, dùng chung với seed Hardhat local. Lần tạo mới cần Internet để tải ảnh, rồi ảnh được lưu qua storage của backend (Pinata trên production). Tải ảnh lỗi thì seed dừng, không thay bằng ảnh ngẫu nhiên. Avatar chỉ được điền khi đang trống; tác phẩm đã seed trước đó giữ nguyên ảnh và metadata, nhất là NFT đã mint. Để kiểm tra nguồn mới ở local, tạo phiên Hardhat mới rồi chạy lại `npm run seed:local` trong backend. Công cụ cập nhật danh mục nguồn dành cho người bảo trì: `node scripts/refresh-seed-sources.cjs`; cần kiểm tra lại danh sách trước khi dùng vì thứ tự nguồn quyết định chỉ số seed.

Để cấp admin cho một tài khoản thật đã đăng ký trên website production, trong cùng shell chạy:

```sh
npm run admin:grant -- --email "email-ban-cua-ban@example.com"
```

Không thêm `--local`. Người được cấp quyền cần đăng nhập lại và mở `/admin`. Seed không tự chạy khi deploy; cả hai lệnh đều là thao tác vận hành thủ công.

## Avatar Cloudinary và Gallery cộng đồng

Ảnh đại diện và ảnh bìa bộ sưu tập cũng dùng `CLOUDINARY_URL` qua backend: JPG/PNG/WebP tối đa 4 MB, xử lý WebP 400×400 (avatar) hoặc 1600×600 (bìa), lưu tại `krypt/collections/<userId>/avatar` và `krypt/collections/<userId>/cover`. API `/api/collections/images` trả URL CDN để form lưu cùng bộ sưu tập. Ảnh bộ sưu tập đã lưu trước đó vẫn giữ URL hiện tại; ảnh upload mới được lưu vào Cloudinary.

Đặt `CLOUDINARY_URL` trong `backend/.env` khi chạy local và trong **Fly secrets** khi deploy production. Dùng URL dạng `cloudinary://API_KEY:API_SECRET@CLOUD_NAME`; không đưa secret vào frontend hoặc Git. Backend ký yêu cầu upload, nén avatar thành WebP 512×512 và lưu trong thư mục riêng của từng tài khoản trên Cloudinary. Người dùng tải ảnh từ máy hoặc chọn lại ảnh mình đã tải lên tại `/profile/personal`; ảnh hiển thị qua `res.cloudinary.com`. Thư viện chỉ liệt kê avatar của chính tài khoản đang đăng nhập. Ảnh tác phẩm/NFT tiếp tục dùng luồng Pinata và kiểm duyệt hiện có.

Gallery tại `/gallery` dẫn đến `/create` để đăng ảnh trưng bày miễn phí. Tác phẩm công khai có lượt thích và bình luận; trang nghệ sĩ có nút theo dõi. Người xem đọc được nội dung, tài khoản đã đăng nhập mới được tương tác. Chỉ chủ bình luận hoặc admin được xóa bình luận. Trước khi chạy bản backend mới trên production, áp dụng migration `20261218_gallery_social` bằng `prisma migrate deploy` như quy trình deploy hiện có.
