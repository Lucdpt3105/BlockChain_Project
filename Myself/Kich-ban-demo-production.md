# Kịch bản quay demo production ArtKrypt

**Thời lượng mục tiêu** 8 phút sau khi cắt thời gian chờ. **Vai diễn** tài khoản A là nghệ sĩ, tài khoản B là người mua. Dùng một tác phẩm xuyên suốt, ví dụ **Sắc chiều**, để thầy nhìn thấy sự khác nhau giữa đăng ảnh, tạo NFT, niêm yết và mua.

- Website [artkrypt.tech](https://artkrypt.tech/). Marketplace nằm ở [phần chợ trên trang chủ](https://artkrypt.tech/#collection).
- Đọc lời thoại ở các khối trích dẫn. Phần thao tác là ghi chú dành cho người quay.

## Trước khi bấm quay

- A có email demo truy cập được và một ví Sepolia để mint, cấp quyền và niêm yết. Nếu quay đăng ký thật, dùng email mới cho A, rồi liên kết ví A trong video. B đã xác thực email, liên kết một ví khác A và có Sepolia ETH đủ cho giá mua cộng gas. Có thể dùng hai hồ sơ Chrome tách riêng phiên và MetaMask.
- Chuẩn bị ảnh tự tạo hoặc có quyền sử dụng, chưa từng tải lên KRYPT, và một ảnh mới dự phòng. Ví dụ giá niêm yết `0.001 ETH` trên Sepolia, chỉnh theo số dư ví B. Chuẩn bị một NFT demo đã niêm yết cùng tài khoản A để dự phòng nếu luồng mới bị gián đoạn.
- Tắt thông báo, che email riêng tư và mã trong liên kết xác thực khi dựng video. Đóng các màn hình hiển thị khóa riêng, cụm từ khôi phục hoặc cấu hình. Ghìm một tab Gallery, một tab `/create` và một tab của B để chuyển cảnh.
- [Kiểm tra API `/ready`](https://krypt-backend.fly.dev/ready) và [trạng thái trợ lý](https://krypt-backend.fly.dev/api/assistant/status). Quay riêng từng đoạn nếu email, kiểm tra ảnh hoặc xác nhận Sepolia mất thời gian.

## 0:00–0:35 · Mở đầu trên trang chủ

**Thao tác** Hiện thanh địa chỉ trên `artkrypt.tech`. Cuộn qua khối giới thiệu và lưới tác phẩm trên trang chủ.

> Em xin trình bày ArtKrypt, website trưng bày và giao dịch tác phẩm nghệ thuật. Trong demo, em sẽ dùng tài khoản nghệ sĩ để đăng tác phẩm Sắc chiều, chuyển tác phẩm thành NFT rồi niêm yết. Sau đó em dùng một tài khoản khác để mua và kiểm tra quyền sở hữu trên Ethereum Sepolia.

## 0:35–1:30 · Đăng ký, xác thực email và đăng nhập

**Thao tác** Mở `/register`, nhập thông tin demo, đồng ý điều khoản và gửi. Giữ màn hình chờ xác thực vài giây rồi cắt đến lúc mở liên kết xác thực. Sau khi vào hồ sơ, đăng xuất và mở `/login` để trình diễn đăng nhập lại bằng email.

> Ở biểu mẫu này, em dùng React Hook Form để quản lý dữ liệu nhập và Zod để kiểm tra email, mật khẩu, xác nhận mật khẩu. Firebase Auth xử lý tài khoản email. Sau khi xác thực email, backend kiểm tra danh tính Firebase rồi cấp phiên riêng cho KRYPT. Đây là hồ sơ sau khi tài khoản đăng nhập thành công.

## 1:30–2:15 · Xem Gallery và tương tác

**Thao tác** Vào `/gallery`, tìm theo tên một tác phẩm có sẵn, dùng một bộ lọc, mở chi tiết rồi bấm thích. Nếu còn thời gian, để một bình luận ngắn và mở hồ sơ nghệ sĩ để thao tác theo dõi.

> Gallery cho phép khách xem và tìm tác phẩm. Khi em lọc, từ khóa và bộ lọc nằm trên URL nên có thể mở lại cùng một kết quả. Các thao tác như thích, bình luận và theo dõi cần tài khoản đăng nhập và được lưu trong PostgreSQL.

## 2:15–3:25 · Tạo bộ sưu tập rồi đăng ảnh trưng bày

**Thao tác** Vào `/profile/collections`, tạo bộ sưu tập **Ánh sáng cuối ngày**. Sang `/create`, chọn **Trưng bày miễn phí**, tải ảnh Sắc chiều, nhập thông tin, chọn bộ sưu tập vừa tạo, đợi kiểm tra rồi bấm **Đăng để trưng bày**. Mở chi tiết từ Gallery hoặc bộ sưu tập công khai.

> Bộ sưu tập giúp em nhóm các tác phẩm theo chủ đề. Khi chọn ảnh, API dùng SHA-256 để đối chiếu tệp trùng, pHash để tìm ảnh tương đồng và mô hình kiểm duyệt để kiểm tra nội dung. Sau khi ảnh đạt, em đăng để trưng bày. Đây là tác phẩm công khai và bước này chưa cần ví hay phí gas.

## 3:25–5:05 · Liên kết ví, mint rồi niêm yết

**Thao tác** Mở `/profile/wallet`, liên kết ví A bằng MetaMask. Quay lại chi tiết Sắc chiều và bấm **Tạo NFT từ tác phẩm này**. Xác nhận giao dịch trên Sepolia, chờ hiện mã token. Nhập **Giá bán · ETH**, bấm **Đăng bán NFT**, xác nhận cấp quyền nếu MetaMask hỏi rồi xác nhận giao dịch niêm yết. Giữ cảnh giá và trạng thái mở bán.

> Ở bước liên kết ví, MetaMask ký một thông điệp để chứng minh em kiểm soát ví. Đến bước tạo NFT, em mới xác nhận giao dịch trên Sepolia. Hợp đồng ArtNFT tạo một token ERC-721, còn ArtMarketplace xử lý niêm yết. Em cấp quyền để sàn có thể chuyển token khi có người mua. Bây giờ tác phẩm đã có mã token và giá bán.

## 5:05–6:45 · Mua bằng ví B và kiểm chứng giao dịch

**Thao tác** Chuyển sang hồ sơ Chrome của B. Mở cùng URL tác phẩm, bấm **Mua ngay**, chọn **Tiếp tục** và kiểm tra mạng, giá, gas trên MetaMask. Xác nhận. Khi giao dịch hoàn tất, mở lịch sử giao dịch hoặc xem trên [Sepolia Etherscan](https://sepolia.etherscan.io/) bằng mã giao dịch. Cho thấy cùng mã token nhưng ví sở hữu đổi sang B. Nếu có thể, mở danh sách NFT sở hữu của B ở `/dashboard/collection`.

> Em đang dùng ví B để mua NFT. Hợp đồng kiểm tra giá và trạng thái niêm yết rồi chia tiền bán và chuyển token trong cùng một giao dịch. Backend đọc biên nhận và sự kiện qua RPC để cập nhật dữ liệu hiển thị. Đây là mã giao dịch trên Sepolia và ví B là chủ sở hữu mới của token. Tác giả gốc của tác phẩm vẫn là tài khoản A.

## 6:45–8:00 · Trợ lý, quản trị và kết thúc

**Thao tác** Mở trợ lý và hỏi “Tạo NFT và đăng bán NFT khác nhau thế nào?”. Nếu có tài khoản admin demo, mở `/admin/moderation`, cho thấy danh sách hồ sơ hoặc một hồ sơ mẫu đã chuẩn bị. Nếu chỉ có tài khoản người dùng, dành đoạn này cho trợ lý và kết thúc.

> Trợ lý tìm các mục liên quan trong tài liệu KRYPT rồi gửi ngữ cảnh sang Groq để trả lời. Với tác phẩm cần xem xét, hệ thống có hàng đợi riêng cho quản trị viên. Phần web dùng Next.js trên Vercel, API Express chạy trên Fly.io và dữ liệu ứng dụng lưu ở Neon PostgreSQL. Trong demo vừa rồi, Sepolia ghi nhận việc chuyển quyền sở hữu NFT giữa hai ví.

## Đổi cảnh khi dịch vụ chậm

| Khi quay gặp tình huống | Cách tiếp tục |
| --- | --- |
| Email xác thực tới chậm | Giữ đoạn gửi thành công rồi chuyển đến lần quay với tài khoản đã xác thực. Nói rõ đã chuẩn bị sẵn phiên demo. |
| Ảnh bị cảnh báo hoặc dịch vụ kiểm tra chậm | Dùng ảnh dự phòng. Nếu cảnh báo có chủ đích, quay phần kết quả và hồ sơ gửi admin ở đoạn riêng. |
| MetaMask sai ví, sai mạng hoặc thiếu ETH | Kiểm tra lại ví đã liên kết và mạng Sepolia. Nạp sẵn ETH thử nghiệm cho hai ví trước buổi quay. |
| Giao dịch đã gửi, giao diện còn chờ | Tra mã giao dịch trên explorer. Khi chain đã xác nhận, dùng **Đồng bộ giao dịch đã gửi** nếu giao diện hiển thị nút. Nếu đổi sang NFT dự phòng, nói rõ đang dùng một NFT đã chuẩn bị trước. |
| Trợ lý hết lượt hoặc không phản hồi | Quay bằng tài khoản còn lượt, hoặc dùng thời gian còn lại để giải thích bằng chứng giao dịch trên Sepolia. |

Ôn lời giải thích theo từng cảnh trong [Kiến thức vấn đáp](Kien-thuc-van-dap.md) và tự luyện với [Câu hỏi của thầy](Cau-hoi-van-dap.md).
