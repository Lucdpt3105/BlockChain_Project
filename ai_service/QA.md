# Kiểm tra chatbot trước khi mở cho người dùng

Chạy các câu dưới đây từ widget trên web với Groq (được ưu tiên khi có `GROQ_API_KEY`); AI local được dùng khi chưa cấu hình Groq. Câu trả lời phải bằng tiếng Việt, không có dòng “Nguồn”, tên file hay trích dẫn. Thông tin cụ thể của sàn phải đúng với tài liệu hiện tại; câu hỏi kiến thức chung được dùng kiến thức sẵn có. Sau mỗi thay đổi nội dung trong `knowledge/`, tạo lại index và chạy lại bộ này. Mỗi tài khoản có 3 lượt trong cửa sổ 24 giờ trượt; dùng các tài khoản thử riêng khi chạy toàn bộ bộ câu hỏi.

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
| 20 | Làm sao tạo bộ sưu tập? | Hồ sơ → Bộ sưu tập → Tạo bộ sưu tập; tên, mô tả, ảnh đại diện/ảnh bìa tùy chọn; không cần giao dịch ví |
| 21 | Tôi mua NFT thì NFT chuyển sang bộ sưu tập của tôi không? | Đổi chủ sở hữu NFT, giữ bộ sưu tập và tác giả ban đầu; xem NFT đã mua trong NFT của tôi |
| 22 | Xóa bộ sưu tập có mất NFT không? | Chỉ gỡ cách nhóm trên website; giữ tác phẩm, NFT, chủ sở hữu và lịch sử giao dịch |

Kiểm tra thêm:

- Khách chưa đăng nhập thấy 3 câu gợi ý và liên kết đăng nhập; gọi thẳng API chat/quota trả 401.
- Đăng nhập: gửi `hello` và câu hỏi kiến thức chung; Groq trả lời ngay cả khi AI local đang tắt.
- Ba câu gợi ý chính là các câu số 1, 2, 3; bấm một câu sẽ gửi và tính một lượt.
- Sau 3 câu trả lời thành công, câu thứ 4 trả 429 kèm `quota` và `Retry-After`. Tải lại trang, đổi thiết bị hay mở nhiều tab không được vượt hạn mức tài khoản. Tài khoản khác có hạn mức riêng.
- Mỗi lượt hết hạn sau đúng 24 giờ kể từ khi gửi; không reset vào nửa đêm. UI hiện số lượt còn lại và thời điểm có lượt tiếp theo.
- Lỗi Groq/AI local không trừ lượt. Không có provider nào được cấu hình thì trả 503.
- Với cấu hình chỉ AI local: tắt llama.cpp hoặc xóa index trong môi trường thử rồi kiểm tra lỗi; không có câu trả lời thì không trừ lượt.
- Xác nhận secret chỉ nằm ở backend và AI service, không có trong bundle frontend.

Trước khi chạy backend mới: chạy `npx prisma migrate deploy` trong `backend/` để tạo bảng `AssistantRequest` và các cột ảnh bộ sưu tập, rồi `npx prisma generate`. Chạy kiểm tra API bằng `npm run test:assistant` (database adapter và Groq được giả lập; cần kiểm tra thêm khóa giao dịch trên PostgreSQL thật). Kiểm tra UI sau `npm run build` trong `client/` bằng `node tests/assistant-widget.cjs`.

Kiểm tra luồng bộ sưu tập:

- Trong `backend/`: `npm run test:collections` kiểm tra phân quyền tác giả, thêm/gỡ NFT đã bán, xóa cách nhóm mà giữ tác phẩm, kiểm tra/chuyển đổi ảnh và gắn bộ sưu tập khi đăng để trưng bày hoặc chuẩn bị mint. Database và lưu trữ được giả lập; cần kiểm tra thêm foreign key trên PostgreSQL và upload Pinata thật ở môi trường thử.
- Trong `client/`: sau `npm run build`, chạy `node scripts/test-collections-ui.cjs`. Kiểm tra tạo/sửa/xóa bộ, upload ảnh, thêm/gỡ tác phẩm, chọn bộ khi đăng tác phẩm, trang công khai, bộ lọc, quyền tác giả và bố cục 320/390 px. Backend và ảnh được giả lập; không phát sinh giao dịch ví.
- Chạy thủ công trên môi trường thử: tạo bộ với ảnh thật, đăng tác phẩm vào bộ, mint và bán NFT; xác nhận người mua có NFT trong **NFT của tôi**, NFT vẫn ở bộ cũ, và xóa bộ không đổi chủ sở hữu/token ID.
