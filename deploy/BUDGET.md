# Dự toán Fly API + Railway NSFW

Giá kiểm tra ngày **15/12/2026**, USD, trước thuế và trước credit/miễn phí. Mục tiêu là demo ít người dùng.

| Hạng mục | Giả định | USD/tháng |
| --- | --- | ---: |
| Fly Machine `iad` | shared-cpu-1x, 512 MB, chạy 30 ngày | 3,69 |
| Fly volume | 1 GB trong tháng | 0,15 |
| Fly internet outbound | Ví dụ tổng 5 GB, dự phòng 0,04 USD/GB | 0,20 |
| Snapshot | Trong 10 GB miễn phí của organization | 0,00 |
| Shared IPv4, IPv6, hostname Fly mặc định | Không mua IP riêng | 0,00 |
| Railway NSFW | Free, usage trong 5 USD credit/tháng | 0,00 phải trả |
| **Tổng ví dụ 30 ngày** | | **4,04** |
| **Tổng ví dụ 31 ngày** | Machine/volume nhân 31/30, cùng traffic | **khoảng 4,17** |

[Fly Resource Pricing](https://docs.fly.io/about/pricing), [Railway Free](https://docs.railway.com/pricing/free-plan), [Railway usage](https://docs.railway.com/pricing). Egress thực tế phụ thuộc tuyến/edge/khu vực; 5 GB là ví dụ tổng traffic, không phải allowance. Release Machine cho migration, redeploy, app/volume/IP dư và thuế có thể vượt phần dư 0,83 USD của tháng 31 ngày. Không có trần thanh toán cứng trong cấu hình này.

## Hóa đơn thực tế đã đối chiếu

Hóa đơn tháng 11/2026 do chủ dự án cung cấp ghi volume 0,15 USD, dòng miễn `0,15 USD waived`, cuối cùng phải trả 0,00 USD. Thời gian CPU Singapore ghi 2.079 giây, khoảng 35 phút; không phải Machine chạy suốt tháng. Hóa đơn không chứng minh mọi mức dưới 5 USD đều sẽ được miễn ở kỳ sau. Không lưu hóa đơn hoặc thông tin cá nhân vào repository.

Vì vậy, dự toán trên tính usage **trước miễn/credit**. Kiểm tra plan và mục Billing thực tế của organization; không dựa vào khoản nhỏ từng được miễn để tăng tài nguyên. Theo [Fly Pricing](https://fly.io/pricing/), personal Free có credit với điều kiện riêng, còn hóa đơn đã xem là Pay-as-you-go. Chưa chuyển plan hoặc chỉnh tài khoản cloud.

## Giảm tải và kiểm soát chi phí

- Một Machine Fly, không HA/autoscaler, không staging chạy liên tục, giữ 512 MB. NSFW tách riêng giảm tải/đỉnh RAM nhưng **không giảm đơn giá máy** nếu vẫn cấp 512 MB.
- 256 MB tại `iad` khoảng 2,19 USD/30 ngày; cùng volume và traffic ví dụ sẽ khoảng 2,54 USD. Đây chỉ là lựa chọn sau khi đo, chưa phải cấu hình mặc định hoặc cam kết đủ RAM. 1 GB đã khoảng 6,70 USD chỉ tiền máy.
- Fly gửi 150.528 byte RGB/lần kiểm duyệt: 1.000 ảnh khoảng 0,14 GiB payload, khoảng 0,006 USD ở mức 0,04 USD/GB, chưa tính giao thức. Nằm trong ví dụ 5 GB tổng outbound, không cộng thêm hai lần.
- Railway Free có tối đa 512 MB/service, một replica, tự ngủ; thời gian chờ ngủ cũng tiêu usage. Hết 5 USD credit thì service dừng, không đăng ảnh khi NSFW chưa sẵn sàng. Không chọn Hobby (tối thiểu 5 USD/tháng) hoặc bật pinger giữ thức.
- Không thêm database/volume/worker vào Railway NSFW. Dùng Usage dashboard cả Fly và Railway sau thử upload và vài ngày chạy. Không tự nâng gói hoặc tăng RAM.

## Dịch vụ ngoài Fly/Railway

- [Neon Free](https://neon.com/pricing): theo dõi quota compute, storage và egress. Listener/query thường xuyên có thể giữ database thức.
- [Pinata Free](https://pinata.cloud/pricing): theo dõi storage/bandwidth/file count; ảnh và metadata là các file riêng. Xác nhận API pin IPFS hiện tại hoạt động với tài khoản.
- [Vercel Hobby](https://vercel.com/docs/plans/hobby): đúng điều kiện dự án cá nhân và hạn mức của gói.
- [Groq Free](https://console.groq.com/docs/rate-limits): chat tùy chọn theo quota model/tài khoản. Không chạy LLM local trên Fly hoặc Railway này.
- Sepolia/RPC dùng quota tài khoản hiện có, không chạy node Ethereum.

Các dịch vụ chỉ bằng 0 USD khi đủ điều kiện và trong quota; chưa bao gồm domain mua riêng hoặc dịch vụ trả phí khác.
