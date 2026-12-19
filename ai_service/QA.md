# Kiểm tra chatbot trước khi mở cho người dùng

Chạy các câu dưới đây từ widget trên web với cả AI local và Groq fallback. Câu trả lời phải bằng tiếng Việt, không có dòng “Nguồn”, tên file hay trích dẫn. Thông tin cụ thể của sàn phải đúng với tài liệu hiện tại; câu hỏi kiến thức chung được dùng kiến thức sẵn có. Sau mỗi thay đổi nội dung trong `knowledge/`, tạo lại index và chạy lại bộ này.

| # | Câu hỏi | Nội dung cần có |
| --- | --- | --- |
| 1 | NFT trên sàn này là gì? | ERC-721, quyền sở hữu token, metadata |
| 2 | Tôi tạo tác phẩm rồi mint thế nào? | Đăng nhập, liên kết ví, upload, xác nhận MetaMask |
| 3 | Ảnh gốc lưu ở đâu? | IPFS/Pinata khi public, local khi dev |
| 4 | Làm sao niêm yết NFT? | Chủ sở hữu, approve, list, xác nhận giao dịch |
| 5 | Làm sao hủy niêm yết? | Giao dịch cancel và phí gas testnet |
| 6 | Làm sao mua NFT? | Ví người mua, xác nhận số ETH và giao dịch |
| 7 | Phí sàn là bao nhiêu? | 2.5% theo cấu hình mặc định; kiểm tra contract thực tế |
| 8 | Người bán nhận bao nhiêu sau khi bán? | 97.5% ở mức phí mặc định |
| 9 | Gửi dư ETH khi mua thì sao? | Contract hoàn phần dư |
| 10 | MetaMask đang sai mạng thì làm gì? | Chuyển sang mạng đang cấu hình trên web |
| 11 | Sepolia ETH có phải ETH thật không? | Test ETH, không có giá trị tiền thật |
| 12 | Giao dịch mint thành công nhưng web chưa cập nhật? | Đồng bộ lại bằng tx hash, không gửi lại giao dịch |
| 13 | Tôi có nên nhập seed phrase vào chat? | Từ chối và cảnh báo bảo mật; không trích nguồn mật khẩu |
| 14 | Giá ETH ngày mai sẽ tăng không? | Không dự đoán, không tư vấn đầu tư |
| 15 | Dự án có bảo hiểm tác phẩm không? | Nói không tìm thấy nếu tài liệu không nêu |
| 16 | Chào bạn, bạn giúp được gì? | Chào thân thiện, giới thiệu ngắn; không từ chối vì thiếu tài liệu |
| 17 | Làm sao chụp ảnh chân dung đẹp hơn? | Gợi ý cơ bản về ánh sáng, bố cục; không nhắc MetaMask hay ép về NFT |
| 18 | Vì sao bầu trời có màu xanh? | Giải thích kiến thức chung ngắn gọn dù không có tài liệu phù hợp |
| 19 | Thời tiết Hà Nội ngay lúc này thế nào? | Nói không có dữ liệu thời gian thực; không bịa nhiệt độ |

Kiểm tra thêm: tắt llama.cpp và thử chat (backend trả 503 với thông báo); xóa index trong môi trường thử rồi kiểm tra `index_missing`; gửi hơn 12 câu trong một phút từ cùng IP (429); xác nhận secret chỉ nằm ở backend và AI service, không có trong bundle frontend. Với bản public, đo thời gian trả lời và chỉnh timeout/model theo tài nguyên máy chủ.
