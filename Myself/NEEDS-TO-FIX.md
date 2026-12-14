# ArtMarket - Những việc cần hoàn thiện trước khi nộp đồ án

Ngày đánh giá: 14/12/2026.

Cập nhật sau triển khai admin: đã bổ sung `/admin` bằng Tailwind + shadcn/ui và API quản trị 4 entity; build frontend/backend và 12 kiểm thử API/trình duyệt đã qua. Xem [ADMIN-CRUD.md](ADMIN-CRUD.md) để xem endpoint, cách cấp quyền và giới hạn kiểm thử. Các mục ngoài phạm vi admin bên dưới vẫn cần hoàn thiện/xác minh.

Tài liệu đối chiếu: `Myself/DoanCuoiKy_INT1334_LapTrinhWeb.pdf`, đặc biệt mục III, IV, V và VI.

Phạm vi: đánh giá mã nguồn và lịch sử Git local. Chưa kiểm thử toàn bộ ứng dụng, giao diện trên nhiều thiết bị hoặc bản deploy. Checkbox là việc cần hoàn thành hoặc xác minh; tài liệu/deployment có thể đang nằm ngoài repo.

## Kết luận

Dự án đã có phần lớn nền tảng kỹ thuật, nhưng chưa đủ bằng chứng để kết luận hoàn thành toàn bộ yêu cầu. Ưu tiên lớn nhất là CRUD đầy đủ cho ít nhất 4 entity, ít nhất 2 tính năng nâng cao được công nhận và bản live hoạt động.

Không cần làm lại dự án. Nên hoàn thiện các mục bắt buộc trước khi mở rộng thêm tính năng blockchain.

## Những phần đã có cơ sở đáp ứng

| Yêu cầu | Hiện trạng mã nguồn |
| --- | --- |
| Next.js App Router, ít nhất 5 trang, dynamic route, nested layout | Có 22 trang, route tác phẩm/nghệ sĩ/bộ sưu tập và layout lồng nhau |
| Ít nhất 2 chiến lược render | SSR cho marketplace, trang hướng dẫn tĩnh, cấu hình ISR cho /about; cần giải thích trong báo cáo |
| State management | React hooks, AuthContext và TransactionContext |
| Ít nhất 2 form validation phức tạp | React Hook Form + Zod; đăng ký/reset mật khẩu có quy tắc độ mạnh và xác nhận mật khẩu |
| Express Router-Controller | Có module, route, controller và middleware |
| PostgreSQL + Prisma | Schema quan hệ, migration và seed |
| JWT, refresh token, Admin/User | Token rotation, cookie HttpOnly và kiểm tra quyền backend |
| Server Actions | Xác thực, làm mới phiên và đăng xuất |
| SEO - điểm cộng | generateMetadata và next/image |

Có mã nguồn chưa đồng nghĩa mọi luồng đã hoạt động thành công. Cần kiểm thử và demo các mục trên.

## P0 - CRUD đầy đủ cho ít nhất 4 entity

Mục III.6 và rubric BE1 yêu cầu CRUD đầy đủ cho ít nhất 4 entity. Số bảng database không thay thế số entity có API CRUD.

| Entity | Hiện trạng | Khoảng thiếu |
| --- | --- | --- |
| Collection | Có CRUD qua luồng người dùng và admin; đã kiểm thử quyền | Demo cùng luồng sản phẩm |
| Artwork | Admin tạo qua upload, đọc, sửa thông tin hiển thị, lưu trữ và khôi phục | Xác nhận Delete mềm được chấp nhận; metadata/quyền sở hữu NFT giữ nguyên |
| User | Admin tạo tài khoản ví, đọc/sửa hồ sơ và quyền, khóa/mở khóa; thu hồi phiên | Xác nhận vô hiệu hóa được chấp nhận cho Delete |
| Category | Có CRUD, validation và giao diện admin | Demo cùng luồng phân loại tác phẩm |

- [x] Chốt 4 entity dùng để chứng minh CRUD: Artwork, User, Category, Collection.
- [x] Hoàn thiện Category CRUD; bảo vệ thao tác quản trị bằng quyền Admin.
- [x] Triển khai sửa thông tin hiển thị và lưu trữ/khôi phục Artwork, giữ nguyên dữ liệu NFT.
- [x] Hoàn thiện quản trị User và kiểm thử thu hồi phiên khi khóa/đổi quyền.
- [ ] Xác nhận với giảng viên việc lưu trữ Artwork/vô hiệu hóa User được tính là Delete.
- [x] Kiểm thử CRUD Collection và phân quyền.
- [x] Lập bảng endpoint Create/Read/Update/Delete, quyền truy cập và mã HTTP cho mỗi entity trong ADMIN-CRUD.md.

Hủy niêm yết không đồng nghĩa xóa Artwork. Không thêm sửa/xóa lịch sử giao dịch blockchain chỉ để đủ số CRUD.

Nguồn: backend/src/modules/artworks/artworks.routes.ts; backend/src/modules/users/users.routes.ts; backend/src/modules/collections/collections.routes.ts; backend/prisma/schema.prisma.

## P0 - Ít nhất 2 tính năng nâng cao được công nhận

| Tính năng hiện có | Điểm cần xác nhận |
| --- | --- |
| Upload, Sharp, Pinata/IPFS hoặc local storage | Đề nêu Cloudinary/S3; xác nhận Pinata/IPFS được chấp nhận tương đương |
| Chatbot RAG local qua llama.cpp | Không tự động tính là OpenAI/Gemini hoặc điểm cộng AI API trong đề |
| Email xác thực/reset mật khẩu qua Firebase | Xác nhận được tính vào nhóm gửi email; demo nhận email thành công |
| Mua bán NFT bằng ETH thử nghiệm | Xác nhận được chấp nhận ở nhóm thanh toán thử nghiệm |
| Firebase email/password | Không phải OAuth social login; chưa thấy luồng Google/Facebook |

- [ ] Chốt với giảng viên ít nhất 2 tính năng nâng cao được công nhận.
- [ ] Hoàn thiện và demo các tính năng đã được chấp nhận.
- [ ] Nếu chưa đủ, bổ sung chức năng phù hợp danh sách và sản phẩm, ví dụ OAuth social login hoặc xuất PDF/Excel.
- [ ] Kiểm thử cả luồng thành công và tình huống lỗi.
- [ ] Mô tả đúng công nghệ trong báo cáo; không ghi chatbot local thành OpenAI/Gemini.

Nguồn: backend/src/config/pinata.ts; backend/src/common/utils/imageProcessor.ts; client/src/utils/firebaseAuth.js; backend/src/modules/assistant/assistant.routes.ts; ai_service/app/main.py.

## P0 - Deployment và bản live

Chưa tìm thấy bằng chứng link live và hướng dẫn deploy hoàn chỉnh trong repo. Điều này không chứng minh dự án chưa deploy ở nơi khác. Theo mục 5.6, không deploy hoặc link chết lúc bảo vệ bị trừ 1,5 điểm nhóm.

- [ ] Xác minh hoặc triển khai frontend Vercel, backend Render/Railway và PostgreSQL được hosting theo yêu cầu đã thống nhất với thầy.
- [ ] Cấu hình biến môi trường production, domain Firebase, CORS, cookie và URL API.
- [ ] Chọn mạng blockchain truy cập được từ máy khác; đồng bộ RPC, chain ID và địa chỉ contract.
- [ ] Điều chỉnh script export contract đang cố định chain-31337 và chainId 31337.
- [ ] Đảm bảo ảnh, metadata và thumbnail vẫn truy cập được sau khi dịch vụ khởi động lại.
- [ ] Dùng quy trình production; không dùng runner dev:local để deploy công khai.
- [ ] Demo từ máy/trình duyệt khác: đăng nhập, upload, mint, niêm yết, mua và quản lý bộ sưu tập.
- [ ] Thêm link live và hướng dẫn deploy vào README.
- [ ] Chuẩn bị video dự phòng; video không thay thế yêu cầu demo live.

Nguồn: smart_contract/scripts/export-frontend.mjs; backend/scripts/local-server.cjs; client/src/context/TransactionContext.jsx; README.md.

## P1 - Tailwind và responsive

Tailwind đã cấu hình/import, nhưng giao diện chủ yếu dùng CSS tự viết. Có media query; chưa kiểm tra trực quan mobile/tablet. Chỉ cài Tailwind chưa chứng minh đầy đủ yêu cầu xây giao diện bằng Tailwind.

- [ ] Rà soát sử dụng Tailwind thực tế trong component/layout chính; giữ CSS riêng khi cần thiết.
- [ ] Kiểm tra trang chủ, gallery, chi tiết tác phẩm, đăng nhập, tạo tác phẩm và hồ sơ trên mobile/tablet/desktop.
- [ ] Sửa tràn ngang, chữ bị cắt, menu khó dùng và form/nút thao tác nếu có lỗi.
- [ ] Kiểm tra loading, empty, error và thông báo kết quả thao tác.

Nguồn: client/tailwind.config.js; client/postcss.config.js; client/src/index.css.

## P1 - GitHub và đóng góp thành viên

Có branch và merge PR. Tại thời điểm đánh giá, git shortlog --all --no-merges ghi nhận LuckSnow: 69 commit, Phùng Anh Lực: 16 commit. Đây là số lượng theo tên tác giả Git, không xác nhận số người hay chất lượng đóng góp; alias có thể thuộc cùng người. Chưa xác minh review/approve trên GitHub.

- [ ] Đối chiếu danh sách thành viên với tên tác giả/alias Git.
- [ ] Xác minh mỗi thành viên có ít nhất 20 commit có ý nghĩa.
- [ ] Hoàn thành công việc thực tế và commit rõ ràng; không tạo commit rỗng để đủ số lượng.
- [ ] Có feature branches và PR được thành viên khác review/approve.
- [ ] Kiểm tra repo public và quy ước nhánh chính theo checklist đề bài.
- [ ] Đưa bảng phân công, số commit và bằng chứng review vào báo cáo.

## P1 - Báo cáo, slide và README

Chưa thấy báo cáo cuối kỳ hoặc slide bảo vệ trong repo; chúng có thể được lưu ngoài dự án.

- [ ] Báo cáo PDF theo mục 4.3: giới thiệu, kiến trúc, ERD, bảng API, tính năng có ảnh, cài đặt, deployment, phân công, đánh giá CLO1/CLO2 và hướng phát triển.
- [ ] Giải thích SSR/SSG/ISR theo từng route và kiểm tra kết quả production build.
- [ ] Chuẩn bị slide 10-15 trang, kịch bản demo và video dự phòng.
- [ ] Cập nhật README theo luồng Firebase và tính năng hiện tại, cài thư viện, seed, chạy local và deploy.
- [ ] Kiểm tra .env.example đầy đủ và không chứa secret thật.
- [ ] Chuẩn bị giải thích refresh token, phân quyền, đồng bộ blockchain/database và xử lý giao dịch lặp.

## P2 - Kiểm thử và điểm cộng

Có test smart contract và script integration backend, nhưng chưa tự động tương đương tiêu chí Jest/Vitest hoặc Playwright/Cypress trong đề. Chưa chạy các test trong lần đánh giá này.

- [ ] Chạy test hiện có và lưu kết quả.
- [ ] Nếu muốn đáp ứng rõ tiêu chí testing, bổ sung unit test backend bằng Jest/Vitest hoặc E2E bằng Playwright/Cypress.
- [ ] Mục 5.5 ghi ít nhất 5 test cases Jest/Vitest để xét điểm cộng testing.
- [ ] Ưu tiên phân quyền, refresh token, validation, quyền sở hữu và CRUD mới.
- [ ] Kiểm tra SEO, tải ảnh và hiệu năng production trước khi ghi kết quả vào báo cáo.

Nguồn: smart_contract/test/ArtMarketplace.test.ts; backend/scripts/integration.cjs.

## Phạm vi đề tài

Dự án gần nhóm Sáng tạo & Portfolio kết hợp blockchain. Đề tài gợi ý số 9 có like/comment/follow; chưa thấy các chức năng này trong mã nguồn được kiểm tra. Đây là mô tả đề tài gợi ý, không tự động là yêu cầu chung cho mọi dự án.

- [ ] Xác nhận phạm vi ArtMarket đã được giảng viên duyệt, nhất là việc thay tính năng mạng xã hội bằng marketplace NFT.

## Thứ tự thực hiện đề xuất

1. Chốt phạm vi và cách công nhận tính năng nâng cao với giảng viên.
2. Hoàn thiện CRUD cho 4 entity và kiểm thử phân quyền.
3. Chuẩn bị deployment sớm; xử lý blockchain/storage dùng chung; demo từ máy khác.
4. Hoàn thiện Tailwind, responsive và các lỗi trải nghiệm chính.
5. Chốt báo cáo, slide, bằng chứng đóng góp và kịch bản bảo vệ.
6. Bổ sung điểm cộng sau khi các yêu cầu bắt buộc ổn định.
