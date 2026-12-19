# Nhiệm vụ
Kiểm tra và chỉnh sửa giao diện cũng như lỗi hiển thị ảnh của dự án **KRYPT** (Gallery, Artist Profile, Header) theo các yêu cầu dưới đây.

---

## 1. Header: cố định và đồng bộ toàn trang

- Biến `<Header />` thành `sticky top-0 z-50` với nền bán trong suốt: `bg-background/80 backdrop-blur-md border-b`.
- **Lỗi cần sửa:** route `/artists/[id]` đang mất hoàn toàn `<Header />` (chỉ thấy "HỒ SƠ NGHỆ SĨ" sát mép trên). Cần:
  - Kiểm tra `/artists/[id]` có dùng chung layout chứa `<Header />` không (hoặc import `<Header />` giống `/gallery` và `/artworks/[id]`).
  - Kiểm tra `<Header />` và root layout có điều kiện ẩn theo `pathname` nào vô tình chặn `/artists` không.
- Header và footer phải hiển thị đồng nhất trên **tất cả** các trang.

## 2. Icon `lucide-react` và responsive

- **Nav:**
  - Khám phá → `Compass`
  - Của tôi → `User`
  - Bộ sưu tập → `Layers`
  - Trưng bày → `Frame` hoặc `Image`
  - Hướng dẫn → `BookOpen`
  - Đăng tác phẩm → `Plus`
- **Filter / Badge:**
  - Tất cả → `LayoutGrid`
  - Trưng bày → `GalleryVerticalEnd` hoặc `Image`
  - NFT → `Hexagon` hoặc `Sparkles`
- **Responsive:**
  - Từ `md:` trở lên: hiển thị `Icon + Text`.
  - Mobile: ẩn text (`hidden sm:inline`), chỉ hiện Icon kèm `aria-label` / `title` (hoặc Tooltip) để không tràn/rớt dòng.

## 3. Thu gọn typography và layout `/gallery`

- Giảm tiêu đề hero *"Nơi tác phẩm được nhìn thấy."* xuống `text-3xl md:text-4xl lg:text-5xl leading-tight`.
- Giảm padding dọc của hero, bố trí gọn lại để thấy hàng đầu tiên của lưới tác phẩm ngay trong màn hình đầu (above the fold).

## 4. Phân trang cho `/gallery`

- 12 tác phẩm/trang, cấu hình qua constant (ví dụ `ITEMS_PER_PAGE`).
- Đồng bộ trang hiện tại với URL search params (`?page=...`).
- Giữ nguyên các params khác khi đổi trang; **tự reset về trang 1** khi đổi filter hoặc tìm kiếm.
- Tự cuộn nhẹ lên đầu danh sách tác phẩm khi chuyển trang.

## 5. Sửa lỗi vỡ ảnh ở `/artists/[id]`

**5.1. Tìm nguyên nhân gốc**
- Cùng một tác phẩm nhưng `/artworks/[id]` hiển thị bình thường còn `/artists/[id]` vỡ cả 4 ảnh.
- So sánh trường dữ liệu ảnh mà API trả về và hàm chuẩn hóa URL ảnh/IPFS đang dùng ở `/gallery`, `/artworks/[id]` so với `/artists/[id]`.

**5.2. Helper dùng chung**
- Tạo/dùng chung một helper lấy và chuẩn hóa URL ảnh cho **toàn bộ** card tác phẩm.

**5.3. Trải nghiệm tải ảnh**
- Thêm `loading="lazy"`.
- Thêm skeleton khi ảnh đang tải.
- Thêm ảnh fallback / trạng thái lỗi gọn gàng qua `onError`.
- Tối ưu cache ảnh (header cache hoặc `next/image` nếu phù hợp).
- **Nghiên cứu** thử cơ chế tải ảnh từ độ phân giải thấp lên cao nếu ảnh load lâu

**5.4. Chuẩn hóa card trên `/artists/[id]`**
- Chiều cao card đồng đều.
- Tên tác phẩm dùng `line-clamp-2`.
- Nhãn `Trưng bày` / `NFT` không bị cắt khuất.

---

# Đầu ra mong muốn
Sau khi sửa xong, tóm tắt ngắn gọn:
1. Danh sách các file đã thay đổi.
2. Nguyên nhân gốc gây vỡ ảnh ở trang hồ sơ nghệ sĩ.