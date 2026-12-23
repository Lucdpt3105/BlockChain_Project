# Kiến thức vấn đáp ArtKrypt

Đi theo thứ tự của [kịch bản demo](Kich-ban-demo-production.md). Mỗi mục có một câu nói được ngay, phần khái niệm để trả lời khi thầy hỏi sâu và đường dẫn để mở đúng mã nguồn.

## 1. Trang chủ và kiến trúc

> Giao diện em dùng Next.js App Router và React. Backend em dùng Express với TypeScript, cung cấp REST API. Prisma truy vấn PostgreSQL để lưu dữ liệu ứng dụng. Phần tạo và chuyển quyền sở hữu NFT chạy qua hợp đồng Solidity trên Sepolia.

- **App Router** ánh xạ thư mục trong `client/app` thành trang, chẳng hạn `app/gallery/page.jsx` thành `/gallery`. Trang công khai có thể lấy dữ liệu ở server. Thành phần tương tác như form và MetaMask chạy phía trình duyệt.
- **REST API** cho giao diện đọc và ghi tài nguyên qua HTTP. Ví dụ `GET /api/artworks` lấy danh sách tác phẩm, còn `POST /api/artworks/upload` gửi tác phẩm mới. Controller xử lý nghiệp vụ, middleware xử lý các kiểm tra dùng chung như xác thực.
- **Prisma** là ORM, cho phép thao tác với bảng và quan hệ PostgreSQL qua mã TypeScript. Vercel phục vụ Next.js, Fly.io chạy Express trong container và Neon vận hành PostgreSQL. Local dùng PostgreSQL qua Docker và blockchain Hardhat.

[Sơ đồ và kiến trúc](../README.md) · [Express app](../backend/src/app.ts) · [Schema](../backend/prisma/schema.prisma)

## 2. Đăng ký và đăng nhập email

> Em dùng React Hook Form để quản lý dữ liệu biểu mẫu và Zod để khai báo các điều kiện hợp lệ. Firebase Auth xử lý email và mật khẩu. Backend sử dụng Firebase Admin SDK để xác minh ID token, sau đó cấp JWT cho phiên KRYPT.

1. Đăng ký tại `/register`. Zod kiểm tra tên, email, mật khẩu, xác nhận mật khẩu và đồng ý điều khoản. Firebase SDK tạo tài khoản. Ứng dụng lấy thêm mã xác thực từ API rồi gửi liên kết email qua Firebase.
2. Người dùng mở liên kết. Firebase xác thực danh tính qua liên kết. Next.js Server Action gửi ID token cùng mã xác thực về backend để hoàn tất hồ sơ và cấp phiên.
3. Khi đăng nhập lại, Firebase kiểm tra email và mật khẩu. Với email đã xác thực, frontend gửi Firebase ID token qua Server Action tới `/api/auth/firebase/exchange`. Backend xác minh token bằng `firebase-admin`, ánh xạ danh tính vào tài khoản KRYPT và trả phiên.
4. **Access token** là JWT có chữ ký và thời hạn 15 phút trong mã hiện tại. Giao diện gửi qua `Authorization: Bearer …`. **Refresh token** là chuỗi ngẫu nhiên dùng để cấp lại access token. Next.js giữ refresh token trong cookie `HttpOnly`, bật `Secure` khi production. PostgreSQL lưu hash của refresh token. Khi refresh thành công, backend thu hồi token cũ và cấp token mới.
5. Middleware xác minh JWT và đọc trạng thái cùng vai trò hiện tại từ database. Đăng xuất xóa cookie phía Next.js và gọi backend thu hồi refresh token.

**Nếu hỏi thêm về Google, Facebook, Discord hoặc tài khoản cũ**. Google và Facebook đi qua Firebase. Discord có luồng OAuth riêng, sau đó dùng Firebase custom token để đăng nhập vào Firebase và đổi phiên KRYPT. `bcryptjs` hỗ trợ kiểm tra mật khẩu của tài khoản email cũ qua nhánh legacy. Đặt lại mật khẩu email hiện tại dùng Firebase.

[Biểu mẫu](../client/src/components/WalletAuthForm.jsx) · [Firebase SDK](../client/src/utils/firebaseAuth.js) · [Firebase backend](../backend/src/modules/auth/firebase-auth.controller.ts) · [Server Actions](../client/app/actions/auth.js) · [Middleware](../backend/src/common/middlewares/auth.middleware.ts)

## 3. Gallery, chi tiết và tính năng xã hội

> Trang Gallery lấy dữ liệu từ Express khi render phía server. Em đưa từ khóa, danh mục, loại tác phẩm và số trang vào URL. API dùng Prisma để lọc và phân trang. Các nút thích, bình luận và theo dõi gọi API có xác thực.

- **Phân trang** chia danh sách thành từng phần. Gallery yêu cầu 12 tác phẩm mỗi trang. URL giữ các tham số để chia sẻ hoặc quay lại cùng kết quả. `next/image` và thumbnail giúp giảm dữ liệu ảnh tải cho lưới.
- **Khóa chính ghép** xác định một bản ghi từ nhiều cột. `ArtworkLike` dùng cặp `userId` và `artworkId`, nên mỗi tài khoản chỉ có một lượt thích trên một tác phẩm. `ArtistFollow` áp dụng tương tự với người theo dõi và nghệ sĩ.
- `artistId` xác định tác giả của tác phẩm. `ownerId` xác định chủ hiện tại trong dữ liệu ứng dụng và có thể thay đổi khi NFT được bán hoặc chuyển.

[Trang Gallery](../client/app/gallery/page.jsx) · [API tác phẩm](../backend/src/modules/artworks/artworks.controller.ts) · [API tương tác](../backend/src/modules/social/social.routes.ts)

## 4. Bộ sưu tập, kiểm tra ảnh và trưng bày

> Em dùng Prisma để gắn tác phẩm vào bộ sưu tập của tài khoản. Khi tải ảnh, Multer(middleware) nhận tệp và Sharp(thư viện xử lý ảnh) xử lý ảnh thu nhỏ. Backend đối chiếu SHA-256, pHash và kết quả kiểm duyệt trước khi cho đăng. Ảnh và metadata dùng IPFS qua Pinata theo cấu hình triển khai.

- **Quan hệ một–nhiều**. Một tài khoản có thể có nhiều bộ sưu tập. Một bộ sưu tập chứa nhiều tác phẩm. Mỗi tác phẩm có thể thuộc một bộ sưu tập hoặc đứng riêng. API kiểm tra quyền sở hữu khi thêm, gỡ hoặc sửa.
- **Multipart/form-data** cho phép gửi nhị phân của ảnh cùng dữ liệu như tiêu đề, mô tả và mã bộ sưu tập trong cùng yêu cầu. Multer đọc phần tệp, Sharp đọc định dạng và tạo thumbnail. Ảnh hồ sơ có thể dùng Cloudinary khi được cấu hình.
- **SHA-256** tạo dấu vân tay từ byte của tệp để tìm các tệp trùng byte. **pHash** tạo dấu vân tay theo đặc trưng thị giác. Python ImageHash tính pHash, backend so số bit khác nhau bằng **khoảng cách Hamming** để phát hiện hình tương đồng. Kết quả chỉ là tín hiệu trong tập ảnh hệ thống đang đối chiếu.
- **NSFWJS** phân loại nội dung. Theo cấu hình production, Express gọi dịch vụ kiểm duyệt trên Railway. Khi có cảnh báo thích hợp, người dùng có thể gửi hồ sơ để admin xem xét. Kết quả kiểm tra gắn với ảnh gốc, người gửi và thời hạn 24 giờ cho bước đăng. API đối chiếu lại tệp khi xuất bản.
- **IPFS** định danh nội dung bằng CID(content identifier). Pinata  cid khác định danh http, nếu http ở server a sập thì nội dung của mình cũng mất , còn cid thì ở trên mạng lưới dạng băm có định danh duy nhất, metadata để phục vụ truy cập. Metadata là JSON mô tả NFT và tham chiếu đến ảnh. **Trưng bày** tạo bản ghi công khai với `tokenId = null`, cho phép xem ngay mà chưa có giao dịch blockchain hay gas.

[Controller bộ sưu tập](../backend/src/modules/collections/collections.controller.ts) · [Kiểm tra ảnh](../backend/src/modules/artworks/verification.ts) · [Kiểm tra khi xuất bản](../backend/src/modules/artworks/publicationVerification.ts) · [Pinata](../backend/src/config/pinata.ts)

## 5. Liên kết ví và đăng nhập bằng ví

> Em dùng MetaMask và thư viện `siwe` cho Sign-In with Ethereum. Server phát một nonce (number used once - số chỉ dùng 1 lần) ngắn hạn. Người dùng ký thông điệp có nonce bằng MetaMask, Express kiểm tra chữ ký rồi mới liên kết ví hoặc cấp phiên đăng nhập.

- **Kết nối ví** cho giao diện biết địa chỉ đang chọn. **Ký thông điệp SIWE** chứng minh ví đó đã chấp thuận thông điệp của ứng dụng. Server kiểm tra miền, chữ ký và nonce. Nonce dùng một lần, hết hạn sau khoảng 5 phút. Nonce liên kết còn gắn với tài khoản hiện tại và mục đích `LINK`.
- Ký thông điệp SIWE diễn ra ngoài chuỗi và không tốn gas. Mint, cấp quyền, niêm yết, mua và chuyển NFT là các giao dịch thay đổi dữ liệu trên chuỗi nên cần gas. Luồng đăng nhập ví mới có thể yêu cầu xác thực email.
- **ethers.js** kết nối frontend với ví và các contract. Backend dùng ethers để đọc dữ liệu qua JSON-RPC. **ABI** mô tả tên hàm, kiểu tham số và sự kiện để ethers mã hóa lời gọi, giải mã kết quả và log.

[SIWE backend](../backend/src/modules/auth/auth.controller.ts) · [Điều phối ví và giao dịch](../client/src/context/TransactionContext.jsx)

## 6. Tạo NFT và niêm yết

> Em dùng Solidity với OpenZeppelin ERC721URIStorage để tạo NFT. Backend kiểm tra tác phẩm đủ điều kiện và trả URI metadata. Ví gửi giao dịch mint, hợp đồng cấp token ID. Sau đó chủ sở hữu cấp quyền để ArtMarketplace chuyển token khi có người mua và gửi giao dịch niêm yết với giá đã chọn.

1. Với ảnh đã trưng bày, frontend gọi `prepare-mint`. Backend kiểm tra tài khoản là tác giả, ví đã liên kết, trạng thái tác phẩm và kết quả kiểm tra ảnh. Frontend gọi `mintArtwork` qua ví.
2. **ERC-721** chuẩn hóa NFT. `ownerOf(tokenId)` cho biết ví sở hữu và `tokenURI(tokenId)` trả tham chiếu metadata. NFT được định danh bởi mạng, địa chỉ hợp đồng và `tokenId`.
3. Frontend gửi mã giao dịch cho `confirm-mint`. Express đọc biên nhận và kiểm tra hợp đồng, ví gửi, sự kiện `ArtworkMinted` và URI metadata trước khi ghi `tokenId` vào database.
4. **Approve** cấp quyền chuyển token. Giao diện gọi `approve` nếu marketplace chưa có quyền cần thiết. **List** là một giao dịch riêng gọi `listItem`, hợp đồng kiểm tra người gọi đang sở hữu NFT, giá dương và marketplace có quyền chuyển. Đến khi mua thành công, NFT mới đổi chủ trong luồng marketplace.

**Đơn vị giá**. Giao diện nhận số ETH dưới dạng chuỗi. ethers chuyển bằng `parseEther` sang wei, với `1 ETH = 10^18 wei`. Hợp đồng tính bằng số nguyên wei. Prisma dùng `Decimal` để giữ giá hiển thị chính xác.

[ArtNFT](../smart_contract/contracts/ArtNFT.sol) · [ArtMarketplace](../smart_contract/contracts/ArtMarketplace.sol) · [API xác nhận mint](../backend/src/modules/artworks/artworks.controller.ts)

## 7. Mua NFT, phí và đồng bộ dữ liệu

> Ví B gọi `buyItem` với giá đang niêm yết. Hợp đồng kiểm tra người mua, giá và quyền chuyển NFT, rồi chia tiền và chuyển token trong cùng giao dịch. Backend đọc receipt và event để đồng bộ trạng thái giao dịch về PostgreSQL.

- **Receipt** là biên nhận sau khi giao dịch được đưa vào block, chứa trạng thái và log. **Event** là bản ghi do hợp đồng phát ra, ví dụ `ItemSold`. **RPC** là giao diện để ethers hỏi node Ethereum về biên nhận, log hoặc quyền sở hữu hiện tại.
- **Phí sàn** mặc định trong contract là 250 basis points, tức 2,5% giá bán. Ví dụ giá `100 ETH` thì phí sàn `2,5 ETH`, người bán nhận `97,5 ETH`. Gas là khoản riêng ví người mua thanh toán cho giao dịch. Phí sàn có thể thay đổi bởi chủ hợp đồng, nên nói rõ đây là mức mặc định trong mã.
- **Đồng bộ** có đường xác nhận từ frontend sau khi gửi giao dịch và listener phía backend theo dõi sự kiện. Backend đọc trạng thái chuỗi trước khi cập nhật dữ liệu hiển thị. `Transaction.txHash` có ràng buộc duy nhất. Nếu web cập nhật chậm, kiểm tra explorer bằng mã giao dịch rồi dùng chức năng đồng bộ lại khi có.

[Listener](../backend/src/listeners/blockchainListener.ts) · [Đối soát từ dữ liệu chuỗi](../backend/src/modules/artworks/chainSync.ts) · [Hợp đồng mua bán](../smart_contract/contracts/ArtMarketplace.sol)

## 8. Admin và trợ lý

> Admin dùng middleware kiểm tra vai trò rồi xử lý hồ sơ cần xem xét. Trợ lý dùng tài liệu dự án để tạo ngữ cảnh cho Groq. Hai chức năng dùng API riêng.

- **RBAC** cấp quyền theo vai trò. API quản trị kiểm tra `ADMIN`. Admin có thể xem hồ sơ, bằng chứng, kết quả kiểm tra và lưu quyết định kèm lý do. Vai trò admin web và quyền `owner()` của smart contract thuộc hai lớp quyền khác nhau.
- **RAG** là cách truy xuất tài liệu liên quan rồi đưa kết quả vào ngữ cảnh cho mô hình sinh câu trả lời. Với Groq, Express tìm theo từ khóa trong `backend/knowledge`, lấy tối đa bốn mục. `ai_service` dùng FastAPI, FAISS và llama.cpp cho phương án local.
- **Quota** hiện là ba lượt mỗi tài khoản trong cửa sổ trượt 24 giờ. API đặt trước một lượt khi nhận câu hỏi, hoàn lại nếu gọi dịch vụ lỗi theo nhánh xử lý. Railway chạy mô hình kiểm duyệt ảnh, còn Groq phục vụ trợ lý hỏi đáp.

[Admin](../backend/src/modules/admin/admin.routes.ts) · [Duyệt hồ sơ](../backend/src/modules/artworks/verification.controller.ts) · [Truy xuất tài liệu](../backend/src/modules/assistant/groq.ts) · [Quota](../backend/src/modules/assistant/quota.ts)

## 9. Triển khai và kiểm thử

> Em dùng GitHub Actions để chạy CI trước khi deploy, Vercel cho frontend và Fly.io cho API. Prisma migration cập nhật schema trên Neon. Em kiểm tra `/ready` cho kết nối cơ sở dữ liệu và thử từng phụ thuộc qua luồng thật như tải ảnh, đăng nhập và giao dịch Sepolia.

- Khi thầy muốn xem kiểm thử, mở bộ test API, RPC hoặc Hardhat. Có thể nói mục tiêu từng nhóm test và đưa ra một tình huống cụ thể, ví dụ hợp đồng từ chối người bán tự mua tác phẩm.
- Khi cần nêu một hướng cải tiến, chọn một vấn đề đã thấy trong mã, ví dụ lưu nonce có thời hạn trong kho dùng chung khi chạy nhiều backend instance hoặc tối ưu truy vấn fingerprint khi dữ liệu lớn.

[Workflow](../.github/workflows/deploy.yml) · [Lệnh kiểm thử trong README](../README.md#tests) · [Test smart contract](../smart_contract/test/ArtMarketplace.test.ts) · [Triển khai](../DEPLOYMENT.md)

Luyện trả lời thành tiếng với [bộ câu hỏi vấn đáp](Cau-hoi-van-dap.md).
