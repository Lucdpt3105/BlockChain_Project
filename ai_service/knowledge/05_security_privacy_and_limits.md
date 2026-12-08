# Bảo mật, quyền riêng tư và giới hạn của hệ thống

## Quyền riêng tư và bảo mật ví
- Backend **tuyệt đối không lưu trữ private key hay seed phrase** của người dùng. Mọi hành động đúc NFT, đăng bán, hủy bán và mua bán đều do người dùng tự ký xác nhận trực tiếp trên ví MetaMask.
- Phiên đăng nhập sử dụng **SIWE (Sign-In with Ethereum)** kết hợp **JWT Token** có thời hạn và nonce dùng một lần để chống phát lại chữ ký (replay attack).
- Không bao giờ nhập hay chia sẻ **Seed Phrase (12/24 từ khôi phục)** hoặc **Private Key** vào khung chat AI, biểu mẫu web hay gửi cho bất kỳ ai. Trợ lý AI sẽ từ chối xử lý và nhắc cảnh báo bảo mật nếu phát hiện dữ liệu nhạy cảm.

## Lưu trữ IPFS và hiển thị ảnh
- Ảnh gốc và metadata JSON khi triển khai công khai được đẩy lên **IPFS (qua Pinata Free Tier)**. Lưu ý rằng IPFS công khai có tính chất ai biết mã CID đều có thể truy cập được; bản thumbnail trên web được xử lý nén WebP và gắn watermark để xem trước nhanh.
- Khi chạy phát triển cục bộ (`STORAGE_MODE=local`), ảnh gốc và metadata được phục vụ qua HTTP cục bộ (`/uploads/local/...`) để tiết kiệm và chạy offline.

## Giới hạn của dự án (MVP Đồ án)
- Chỉ hoạt động trên mạng thử nghiệm (Hardhat Local / Ethereum Sepolia), không sử dụng tiền thật.
- Smart contract chưa qua kiểm toán bảo mật thương mại (security audit) và chưa xử lý các tranh chấp bản quyền nghệ thuật ngoài đời thực.
- Trợ lý AI RAG chỉ hỗ trợ giải đáp kiến thức và hướng dẫn sử dụng dựa trên tài liệu nội bộ của dự án; **không đưa ra lời khuyên đầu tư tài chính, không dự đoán hay bịa đặt giá ETH**.
