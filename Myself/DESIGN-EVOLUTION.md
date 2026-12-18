# KRYPT Design Evolution

Trang chủ là nguồn tham chiếu. Phase giao diện giữ nguyên `client/src/App.jsx`, `Hero.jsx`, logo, holographic card, mesh gradient và ambient glow của trang chủ.

## Ngôn ngữ hiện có

- Nền `#0f0e13` và các lớp xanh/tím khuếch tán; ánh sáng mạnh tập trung vào thẻ holographic.
- Chữ Poppins, heading nhẹ và khoảng cách chữ âm; chữ phụ `#b3b3c7`, điểm nhấn xanh `#a5b6ff`, nút chính `#2952e3`.
- Content width trang chủ 1120px, nhiều khoảng trống quanh Hero; nhận diện KRYPT trắng trên nền tối.

## Phát triển trên trang còn lại

- Gallery dùng tiêu đề lớn, danh mục chữ và dòng tranh masonry để nhịp thị giác thay đổi theo tỷ lệ tranh. Ảnh đứng trực tiếp trên nền, không nằm trong thẻ viền.
- Trang chi tiết dùng chính ảnh tác phẩm làm ambient blur rất nhẹ ở nền. Preview được mở rộng; thuộc tính và thông tin chain dùng đường kẻ thay cho thẻ lồng thẻ.
- Portfolio, hồ sơ, Studio, marketplace và hướng dẫn dùng khoảng thở và đường phân chia mảnh. Các hành động giao dịch, biểu mẫu và trạng thái vẫn giữ nguyên luồng hiện có.
- Chuyển động chỉ ở hover ảnh, icon và tương tác ngắn; `prefers-reduced-motion` được tôn trọng.

CSS mới được đặt trong `interior-evolution.css` và `gallery-evolution.css` với selector giới hạn theo trang. Khi chỉnh trang chủ cần phê duyệt riêng.
