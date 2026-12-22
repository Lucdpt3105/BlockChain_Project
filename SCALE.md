# Nếu ứng dụng có 10.000 người dùng thì cải tiến gì?

[Quay lại báo cáo ArtKrypt](README.md)

**10.000 tài khoản chưa đủ để quyết định số máy chủ.** Nếu 500 người đang hoạt động và mỗi người gọi 1 API mỗi 10 giây, tải trung bình là 50 yêu cầu/giây. Nếu cả 10.000 người cùng hoạt động với tần suất đó, tải là 1.000 yêu cầu/giây. Hai ví dụ chưa tính tải ảnh, yêu cầu phát sinh khi render trang hoặc các đợt mint tập trung.

Đây là phương án đề xuất. Khả năng chịu tải thực tế cần được đo.

| Ưu tiên | Điểm cần xử lý trong KRYPT | Cải tiến |
| --- | --- | --- |
| 1. Gallery và PostgreSQL | [API tác phẩm](backend/src/modules/artworks/artworks.controller.ts) chỉ phân trang khi có `page`. Các client cũ có thể lấy toàn bộ dữ liệu. | Cập nhật client cũ rồi bật phân trang mặc định. Đo truy vấn chậm, kiểm tra kế hoạch thực thi trước khi thêm index và giới hạn tổng kết nối Prisma. Dùng CDN cho thumbnail công khai. |
| 2. Đăng nhập và giới hạn truy cập | [Nonce SIWE](backend/src/modules/auth/auth.controller.ts) và [bộ đếm API](backend/src/app.ts) nằm trong từng tiến trình. Hai bước đăng nhập có thể đến hai máy khác nhau. | Dùng Redis chung, đặt hạn nonce 5 phút và tiêu thụ một lần bằng thao tác nguyên tử. Chia sẻ bộ đếm và cấu hình JWT giữa các máy. |
| 3. Ảnh tải lên | Kiểm tra ảnh tốn CPU. Ảnh chờ duyệt lưu cục bộ nên máy khác có thể không đọc được. | Dùng kho tệp riêng dùng chung, đưa tác vụ xử lý ảnh vào hàng đợi và trả mã công việc để giao diện tra cứu. Chỉ cho đăng sau khi kiểm tra đạt. |
| 4. Đồng bộ blockchain | [Mỗi tiến trình API](backend/src/server.ts) khởi động listener và tác vụ dọn tệp. Nhiều máy có thể cùng xử lý một sự kiện. | Tách worker, lưu mốc block và chống ghi trùng theo chain ID, transaction hash và log index. Khi RPC lỗi, thử lại từ mốc đã lưu và kiểm tra lại receipt. |
| 5. Tăng số máy | Các yêu cầu đọc, tải ảnh và giao dịch có chi phí khác nhau. | Đặt các bản sao API sau bộ cân bằng tải, dùng `/ready` để điều phối. Tăng số API và worker độc lập theo độ trễ và độ dài hàng đợi. |

**Cách kiểm chứng.** Dùng k6 trên môi trường thử nghiệm, tăng dần từ 50 đến 1.000 yêu cầu/giây với tỷ lệ đọc và ghi dựa trên log. Đo độ trễ p95, tỷ lệ lỗi, số kết nối DB, thời gian chờ kiểm duyệt và độ trễ đồng bộ block. Thử cả trường hợp đăng nhập qua hai máy và phát lại cùng sự kiện để kiểm tra tính đúng đắn khi tăng tải.
