# Dự toán Fly dưới 5 USD/tháng

Giá kiểm tra ngày **15/12/2026**, USD, chưa thuế; dự toán trước credit. Mục tiêu là demo ít người dùng, không phải mức trần thanh toán tự động.

| Hạng mục | Giả định | USD/tháng |
| --- | --- | ---: |
| Machine ở `iad` | shared-cpu-1x, 512 MB, 30 ngày liên tục | 3,69 |
| Volume | 1 GB, giữ cả tháng | 0,15 |
| Internet outbound | Ví dụ 5 GB, dự phòng mức 0,04 USD/GB cho traffic châu Á | 0,20 |
| Snapshot | Trong 10 GB miễn phí của organization, không bị app khác dùng hết | 0,00 |
| IPv4 dùng chung, IPv6, hostname Fly mặc định | Không mua IP riêng | 0,00 |
| **Tổng ví dụ 30 ngày** | | **4,04** |
| **Tổng ví dụ 31 ngày** | Machine và volume nhân 31/30, cùng traffic | **khoảng 4,17** |

Giá từ [Fly Resource Pricing](https://docs.fly.io/about/pricing) và [Fly Pricing](https://fly.io/pricing/). Egress thực tế phụ thuộc tuyến/edge/khu vực; 5 GB là giả định sử dụng, không phải dung lượng được tặng. Còn khoảng **0,83 USD** trong tháng 31 ngày cho migration Machine, lưu lượng khác và sai số. Thuế, app khác cùng organization, volume/IP dư, redeploy nhiều hoặc traffic tăng có thể làm vượt 5 USD. Kiểm tra Usage/Billing sau upload thử; dự toán không thay thế hóa đơn.

Fly hiện công bố personal **Free plan** có 5 USD usage mỗi tháng sau khi thêm thẻ, tối đa 3 Machines và 5 GB volumes. Xác nhận plan thực tế trong Billing: nếu đủ điều kiện và tổng usage trong hạn mức, tiền tài nguyên được credit bù có thể là 0 USD. **Vượt 5 USD sẽ tự chuyển Pay As You Go**, không tự ngắt. Không tính credit vào mức 4,04 USD trên để phương án vẫn có ý nghĩa với tài khoản trả theo usage.

1 GB RAM ở `iad` đã khoảng 6,70 USD/30 ngày chỉ riêng Machine; cấu hình cũ 2 GB chạy liên tục không phù hợp ngân sách. Đổi region sang Singapore cũng cần tính lại giá, không áp dụng số `iad`.

## Các dịch vụ ngoài Fly

- [Neon Free](https://neon.com/pricing): hiện có 100 CU-hours/tháng/project, 1 GB database và 5 GB egress/project. Theo dõi compute vì listener/DB queries có thể giữ database hoạt động; không mặc định scale-to-zero luôn xảy ra.
- [Pinata Free](https://pinata.cloud/pricing): 1 GB storage, 10 GB bandwidth; bảng giá còn nêu 500 files và 10K requests. Một artwork có ảnh và metadata nên số artwork thấp hơn số files. Xác nhận quyền pin IPFS của tài khoản với API SDK hiện tại trước khi deploy; hết quota thì giảm demo/dọn dữ liệu phù hợp, không tự nâng gói.
- [Vercel Hobby](https://vercel.com/docs/plans/hobby): dùng cho dự án cá nhân phi thương mại đúng điều khoản/hạn mức; xác nhận trước nếu marketplace dùng thương mại.
- [Groq Free](https://console.groq.com/docs/rate-limits): AI chat tùy chọn, bị giới hạn theo model/tài khoản. Không cần nâng plan để chạy kiểm duyệt ảnh NSFWJS.
- Sepolia/RPC dùng hạn mức miễn phí tài khoản hiện có; không chạy node Ethereum hoặc AI chat local trên Fly Machine này.

Chi phí bên ngoài chỉ bằng 0 khi đủ điều kiện và trong quota. Giữ ảnh đi thẳng gateway Pinata để tránh chuyển ảnh công khai qua Fly không cần thiết. Không tạo thêm môi trường staging chạy liên tục trong cùng ngân sách.
