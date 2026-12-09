Bước 1 — Bật PostgreSQL (Docker Desktop phải đang chạy)

Tại thư mục gốc h:\Programming\BlockChain_Project:

powershell
docker compose up -d postgres_db
Bước 2 — Bật Blockchain ảo (Terminal 1)
powershell
cd smart_contract
npm run node -- --hostname 127.0.0.1

Giữ cửa sổ này mở. Hardhat sẽ in ra 20 tài khoản test kèm Private Key và 10.000 ETH ảo.

Bước 3 — Deploy Contract & Chạy Backend (Terminal 2)

Mỗi lần khởi động lại npm run node, blockchain local sẽ reset nên bạn cần deploy lại contract và xuất ABI:

powershell
cd smart_contract
npm run deploy:local
npm run export:frontend

Sau đó đẩy schema vào DB, build và khởi động Backend ở cổng 4002:

powershell
cd ..\backend
node scripts/local-prisma.cjs db push
npm run build
npm run dev:local

(Bạn có thể kiểm tra nhanh bằng cách vào http://127.0.0.1:4002/health).

Bước 4 — Chạy Frontend (Terminal 3)
powershell
cd client
npm run dev -- --host 127.0.0.1 --port 3000 --strictPort

IMPORTANT

Mở trình duyệt tại đúng địa chỉ http://127.0.0.1:3000 (không dùng localhost:3000), vì auth.controller.ts đối chiếu siwe.uri với CLIENT_URL=http://127.0.0.1:3000 — dùng localhost sẽ bị lỗi "Sai nguồn hoặc mạng ký.".

3. Kịch bản bấm test thủ công trên MetaMask + Trình duyệt
Chuẩn bị 2 ví test trong MetaMask:
Import 2 Private Key từ danh sách mà npm run node in ra (ví dụ Account #1 làm Nghệ sĩ, Account #2 làm Người mua). Tuyệt đối không dùng ví chứa tiền thật.
Kết nối ví & chuyển mạng (Ví 1):
Bấm Kết nối ví trên web. Nếu MetaMask đang ở mạng khác, bấm Chuyển mạng để web tự thêm mạng Hardhat Local (Chain ID 31337, RPC http://127.0.0.1:8545).
Ký thông điệp SIWE trên MetaMask (không mất gas) để đăng nhập.
Test Tạo NFT & Đăng bán (Ví 1):
Bấm Tạo NFT, chọn ảnh (PNG/JPG/WEBP/GIF, tối đa 25 MB), điền tên, mô tả, giá 
→
→ bấm Tạo NFT 
→
→ xác nhận giao dịch mintArtwork trên MetaMask.
Web tự chuyển sang tab Của tôi, hiển thị ảnh thumbnail đã nén + watermark.
Nhập giá bán (VD 0.1 ETH) trên card vừa tạo 
→
→ bấm Đăng bán 
→
→ xác nhận 2 giao dịch liên tiếp (approve cho ArtMarketplace, sau đó listItem).
Chuyển sang tab Đang bán để xác nhận tác phẩm đã lên sàn.
Test Mua NFT (Ví 2):
Mở MetaMask, đổi sang Account #2. Ký SIWE cho ví này nếu được yêu cầu.
Tại tab Đang bán, bấm Mua NFT 
→
→ xác nhận thanh toán ETH ảo trên MetaMask.
Kiểm tra: tác phẩm chuyển sang tab Của tôi của Ví 2, và số dư ETH ảo của Ví 1 tăng đúng 97.5% giá bán (trừ 2.5% phí sàn về Account #0). Bạn có thể test thêm nút Hủy niêm yết hoặc đăng bán lại từ Ví 2.

(Mẹo: nếu muốn kiểm tra toàn bộ backend + contract tự động trước khi test tay, sau Bước 3 bạn có thể chạy cd backend; npm run test:integration — chú ý script này sẽ tạo 1 tác phẩm test mẫu trong DB để bạn nhìn thấy luôn trên UI).