# Điều chỉnh giao diện KRYPT

Triển khai theo `Myself/prompt.md`. `Myself/artworksid.md` đang là file trống khi kiểm tra.

## Kết quả

- Header sticky, nền mờ, icon Lucide, tên menu thu gọn trên mobile; header/footer được render duy nhất trong root layout, kể cả trang nghệ sĩ và trang lỗi.
- Gallery có hero nhỏ hơn, lưới 3/2/1 cột, 12 tác phẩm/trang qua `ITEMS_PER_PAGE`, đồng bộ URL, giữ cả tham số lặp, reset trang khi lọc/tìm và cuộn lên danh sách khi đổi trang.
- Hồ sơ nghệ sĩ dùng card đều chiều cao, tên tối đa hai dòng, badge nằm trong khung ảnh, avatar dự phòng và trạng thái chưa có tác phẩm.
- Ảnh card dùng chung cách chọn thumbnail/original và chuẩn hóa URL. Có lazy loading, skeleton, thử URL trực tiếp khi Next optimizer lỗi, gateway IPFS dự phòng và trạng thái không tải được ảnh.

## Nguyên nhân lỗi ảnh phát hiện trong code

Trang nghệ sĩ trước đây render `<img>` với duy nhất `thumbnailUrl`; không có nguồn ảnh gốc dự phòng. Helper riêng `getArtworkImage` đổi `ipfs://` thẳng sang `ipfs.io`, trong khi các component khác dùng gateway Pinata được cấu hình và component `ResilientImage`. Vì vậy cùng tác phẩm có thể tải được qua gateway/nguồn dự phòng ở trang khác nhưng trang nghệ sĩ chỉ hiển thị ảnh lỗi khi URL đầu tiên thất bại.

Đã thống nhất trang nghệ sĩ với cơ chế chung và loại bỏ khác biệt gateway ở helper server. Chưa kiểm chứng tình trạng HTTP của bốn URL ảnh thật vì phiên kiểm tra không chạy backend/database dự án; kiểm thử trình duyệt dùng API và ảnh fixture, có chủ động mô phỏng thumbnail hỏng và gateway lỗi.

## Ảnh nhỏ lên ảnh lớn và cache

Giữ thumbnail trước, dùng `next/image` với `sizes`/`srcset` để lấy kích thước phù hợp và giữ cấu hình cache ảnh hiện có (TTL tối thiểu 86400 giây). Khi xem ảnh lớn mới ưu tiên original. Chưa tải original sau mỗi thumbnail thành công vì điều đó tăng băng thông cho toàn bộ lưới; chưa có blur thumbnail riêng trong API để làm placeholder từ ảnh thật. Skeleton giữ bố cục trong khi tải, ảnh xuất hiện nhẹ khi hoàn tất.

## File giao diện thay đổi

- `client/app/layout.jsx`
- `client/app/profile/layout.jsx`
- `client/app/dashboard/layout.jsx`
- `client/app/how-it-works/page.jsx`
- `client/app/collections/[id]/page.jsx`
- `client/app/artists/[walletAddress]/page.jsx`
- `client/app/gallery/page.jsx`
- `client/app/lib/server-api.js`
- `client/src/App.jsx`
- `client/src/components/Navbar.jsx`
- `client/src/components/GalleryExplorer.jsx`
- `client/src/components/CollectionsMarketplace.jsx`
- `client/src/components/ArtworkDetail.jsx`
- `client/src/components/ArtworkCard.jsx`
- `client/src/components/ArtworkPreview.jsx`
- `client/src/components/MarketplaceCards.jsx`
- `client/src/components/NFTManagementCard.jsx`
- `client/src/components/ResilientImage.jsx`
- `client/src/components/ArtworkImage.jsx` (mới)
- `client/src/utils/api.js`
- `client/src/utils/artworkImage.js` (mới)
- `client/src/site-chrome.css` (mới)
- `client/src/gallery-evolution.css`
- `client/src/interior-evolution.css`
- `client/scripts/test-gallery-ui.cjs` (mới)

## Kiểm tra

Chạy từ `client/`:

```powershell
npm run build
node scripts/test-gallery-ui.cjs
```

Script dùng cổng 4002 và 3108 cho fixture API và Next, tự đóng sau khi chạy. Kiểm tra phân trang, giữ/reset query params, tải ảnh gốc dự phòng, đổi gateway, trạng thái ảnh lỗi, chiều cao card và không tràn ngang ở 1440/768/640/390/320px. Kiểm tra header/footer ở Gallery, hồ sơ nghệ sĩ, hướng dẫn, hồ sơ cá nhân, đăng nhập, quản trị và trang không tồn tại.

Ảnh chụp dùng dữ liệu fixture: `gallery-desktop.png`, `gallery-mobile.png`, `artist-desktop.png`, `artist-mobile.png` trong thư mục này.
