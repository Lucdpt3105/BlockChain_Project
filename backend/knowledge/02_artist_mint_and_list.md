# Hướng dẫn tạo, mint, niêm yết và hủy niêm yết NFT

## Cách kết nối ví và đăng nhập SIWE
1. Mở website và bấm **Kết nối ví** ở góc trên bên phải.
2. Chọn tài khoản MetaMask bạn muốn dùng và xác nhận kết nối với trang web.
3. Ký thông điệp **SIWE (Sign-In with Ethereum)** hiện trên MetaMask. Bước ký đăng nhập này hoàn toàn **miễn phí gas** và dùng để chứng minh bạn là chủ sở hữu ví mà không cần mật khẩu.
4. Nếu đang ở sai mạng blockchain, bấm nút **Chuyển mạng** hiển thị trên banner cảnh báo để MetaMask chuyển về đúng mạng của sàn (Hardhat Local `31337` hoặc Sepolia `11155111`).

## Cách tải ảnh lên và đúc (Mint) NFT
1. Bấm nút **Tạo NFT** trên trang chủ.
2. Chọn file ảnh tác phẩm (hỗ trợ định dạng **PNG, JPG, WEBP, GIF**, dung lượng tối đa **25 MB**).
3. Nhập **Tên tác phẩm** (tối đa 120 ký tự), **Mô tả** (tùy chọn) và **Giá dự kiến (ETH)**.
4. Bấm **Tạo NFT**:
   - Backend sẽ tự nén ảnh preview định dạng WebP (tối đa 800px) kèm watermark `ART MARKETPLACE • PREVIEW`, đồng thời đẩy ảnh gốc và file metadata JSON lên IPFS (hoặc local storage khi dev) để lấy `metadataUri`.
   - MetaMask bật lên yêu cầu xác nhận giao dịch `mintArtwork`. Bạn bấm **Confirm** và chờ blockchain xác nhận.
5. Khi hoàn tất, tác phẩm xuất hiện trong **NFT của tôi**, đã mint và chưa niêm yết. Bộ sưu tập chủ đề được chọn riêng khi đăng tác phẩm hoặc trong **Hồ sơ → Bộ sưu tập**.

## Cách đăng bán (Niêm yết / List) NFT
1. Vào tab **Của tôi**, tìm tác phẩm bạn đang sở hữu.
2. Nhập giá bán muốn niêm yết (phải lớn hơn `0 ETH`) rồi bấm **Đăng bán**.
3. MetaMask sẽ yêu cầu xác nhận **2 giao dịch liên tiếp**:
   - Giao dịch 1 (`approve`): Cấp quyền cho hợp đồng `ArtMarketplace` được phép chuyển giao NFT khi có người mua.
   - Giao dịch 2 (`listItem`): Ghi thông tin niêm yết lên sàn với mức giá bạn đã chọn.
4. Sau khi xong, tác phẩm chuyển sang tab **Đang bán** để người khác có thể mua.

## Cách hủy niêm yết (Cancel Listing)
Nếu tác phẩm đang ở trạng thái **Đang bán** và bạn là người đăng bán (hoặc chủ sàn), bạn có thể bấm nút **Hủy niêm yết** trên thẻ tác phẩm và xác nhận giao dịch `cancelListing` trên MetaMask. Tác phẩm sẽ được gỡ khỏi sàn và quay về tab **Của tôi**.
