# Câu hỏi của thầy và câu trả lời mẫu

Tập trả lời mỗi câu trong 20–40 giây. Bắt đầu bằng một câu trả lời thẳng, rồi lấy ví dụ từ tác phẩm **Sắc chiều**. Nếu thầy hỏi “đoạn nào trong code?”, mở tệp ở cuối chủ đề.

## Kiến trúc và lập trình web

**1. Em làm đề tài gì và blockchain giải quyết phần nào?**

> ArtKrypt cho nghệ sĩ đăng ảnh, gom tác phẩm và bán dưới dạng NFT (1 dang tài sanr số được lưu trữ trên blockchain). Blockchain ghi quyền sở hữu token và giao dịch mua bán để người xem có thể đối chiếu độc lập. PostgreSQL vẫn phục vụ dữ liệu ứng dụng như hồ sơ, tương tác và tìm kiếm.
Một NFT thực chất không phải là file ảnh hay video nằm trong ví của mình, mà là một bản ghi dữ liệu trên Smart Contract gồm:

Contract Address: Địa chỉ của bộ sưu tập NFT trên blockchain.
Token ID: Một con số định danh duy nhất cho NFT đó trong contract (ví dụ: #1, #2, #42). Sự kết hợp (Contract Address + Token ID) là duy nhất trên toàn mạng lưới.
Owner: Địa chỉ ví (MetaMask) hiện đang sở hữu Token ID đó.
Token URI: Đường dẫn (thường là ipfs://<CID>) trỏ tới file JSON metadata chứa tên, mô tả, thuộc tính (attributes) và link file ảnh/artwork.

**2. Vì sao dùng Next.js cùng Express? Một request Gallery chạy thế nào?**

> Next.js đảm nhiệm routing và render trang. Express tập trung REST API và nghiệp vụ. Khi vào Gallery, Next đọc tham số trên URL và gọi `GET /api/artworks`. Express dùng Prisma truy vấn dữ liệu, rồi Next render danh sách. Lọc và thao tác giao diện dùng các thành phần React phía trình duyệt.

**3. Em triển khai ở đâu? `/ready` chứng minh điều gì?**

> Frontend chạy trên Vercel, Express trên Fly.io, PostgreSQL trên Neon. `/ready` cho biết API có thể truy vấn database tại thời điểm gọi. Em kiểm tra riêng đăng nhập, upload, trợ lý và giao dịch Sepolia bằng các thao tác tương ứng.

**4. Vì sao Prisma vẫn dùng migration?**

> Prisma Client cho API truy vấn theo schema. Migration lưu từng thay đổi cấu trúc để áp dụng có thứ tự trên database triển khai. Ví dụ thêm một bảng cho lượt hỏi trợ lý cần có migration trước khi phiên bản backend mới sử dụng bảng đó.

[Routes và middleware](../backend/src/app.ts) · [Gallery](../client/app/gallery/page.jsx) · [Migration](../backend/prisma/migrations) · [CI/CD](../.github/workflows/deploy.yml)

## Đăng ký, phiên và quyền

**5. React Hook Form, Zod, Firebase và Prisma mỗi cái làm gì khi đăng ký?**

> React Hook Form quản lý trạng thái nhập và gửi form. Zod kiểm tra dữ liệu theo schema. Firebase Auth tạo danh tính email và xử lý liên kết xác thực. Sau khi backend xác minh Firebase ID token, Prisma lưu hồ sơ và phiên ứng dụng vào PostgreSQL theo nghiệp vụ của project.

**6. Firebase ID token, access token và refresh token khác nhau như thế nào?**

> Firebase ID token chứng minh với backend danh tính đã đăng nhập qua Firebase. KRYPT cấp access token JWT để gọi API trong 15 phút. Refresh token dùng để cấp lại phiên, nằm trong cookie HttpOnly và backend lưu dạng hash. Mỗi lần refresh thành công, hệ thống cấp refresh token mới.

**7. Backend có tự lưu mật khẩu không? `bcryptjs` dùng ở đâu?**

> Với tài khoản email đăng ký theo luồng hiện tại, Firebase xử lý mật khẩu. Backend dùng `bcryptjs` để so sánh mật khẩu với hash của tài khoản cũ trong nhánh legacy. Đặt lại mật khẩu cho tài khoản Firebase dùng liên kết Firebase gửi qua email.

**8. Kết nối MetaMask đã đủ để người dùng đăng nhập chưa? Nonce làm gì?**

> Kết nối cung cấp địa chỉ ví cho giao diện. Đăng nhập SIWE còn yêu cầu MetaMask ký thông điệp chứa nonce do server cấp. Server xác minh thông điệp và chữ ký rồi mới cấp phiên. Nonce dùng một lần và có thời hạn, giúp ngăn dùng lại thông điệp đã ký để đăng nhập lần sau.

**9. Khác nhau giữa 401 và 403? Nếu người dùng tự mở URL `/admin` thì sao?**

> 401 dùng khi thiếu phiên hợp lệ. 403 dùng khi phiên hợp lệ nhưng thiếu quyền. API admin kiểm tra xác thực và vai trò `ADMIN` ở backend. API quản lý bộ sưu tập còn kiểm tra tài khoản đang thao tác có sở hữu bộ sưu tập đó hay không.

[Form](../client/src/components/WalletAuthForm.jsx) · [Luồng Auth](../backend/src/modules/auth/auth.routes.ts) · [Cấp phiên](../backend/src/modules/auth/auth.service.ts) · [Middleware](../backend/src/common/middlewares/auth.middleware.ts)

## Gallery, ảnh và kiểm duyệt

**10. Bấm thích hai lần thì database có tạo hai lượt không?**

> `ArtworkLike` dùng khóa chính ghép từ ID người dùng và ID tác phẩm. Mỗi cặp có tối đa một bản ghi. Thao tác thích dùng `PUT`, còn bỏ thích dùng `DELETE`.

**11. SHA-256 và pHash dùng làm gì? Vì sao cần cả hai?**

> SHA-256 dùng để nhận diện tệp trùng byte. pHash cho em so sánh đặc trưng thị giác bằng khoảng cách Hamming. Ví dụ cùng hình được lưu lại bằng định dạng hoặc mức nén khác có thể cho SHA-256 khác, nhưng pHash vẫn có thể báo tương đồng. Cả hai kết quả chỉ hỗ trợ sàng lọc ảnh đã biết.

**12. Nếu hệ thống đánh dấu nhầm ảnh thì người dùng làm gì?**

> Người dùng có thể gửi tuyên bố quyền sử dụng và bằng chứng khi hồ sơ cần xem xét. Admin xem kết quả đối chiếu và nội dung rồi ghi quyết định kèm lý do. Hệ thống đánh giá tín hiệu kỹ thuật, còn quyền tác giả có thể cần thêm bằng chứng ngoài hệ thống.

**13. Nếu người dùng đổi ảnh sau khi vừa kiểm tra?**

> Kết quả kiểm tra gắn với tài khoản và tệp đã đưa vào kiểm tra. Khi xuất bản, backend tính lại dấu vân tay của ảnh và so với kết quả lưu trước đó. Nếu ảnh thay đổi hoặc kết quả đã hết hạn, hệ thống yêu cầu kiểm tra lại.

**14. IPFS, Pinata, CID và `tokenURI` liên quan ra sao?**

> IPFS định danh nội dung bằng CID. Pinata dùng để pin nội dung và cung cấp cách truy cập. `tokenURI` trỏ tới JSON metadata, còn JSON có tham chiếu tới ảnh. Nếu gateway đang lỗi thì việc tải ảnh có thể chậm hoặc thất bại trong khi dữ liệu quyền sở hữu token vẫn tra được trên Sepolia.

[Schema](../backend/prisma/schema.prisma) · [Kiểm tra ảnh](../backend/src/modules/artworks/verification.ts) · [Xuất bản](../backend/src/modules/artworks/publicationVerification.ts) · [Hồ sơ duyệt](../backend/src/modules/artworks/verification.controller.ts)

## NFT, niêm yết và mua bán

**15. Trưng bày, mint và niêm yết khác nhau ra sao?**

> Trưng bày tạo một tác phẩm công khai trên web mà chưa có token. Mint tạo token ERC-721 trên Sepolia. Niêm yết là đưa token đã mint lên ArtMarketplace với một giá bán. Một NFT đã mint có thể tồn tại mà chưa được rao bán.

**16. Vì sao MetaMask có thể hiện hai lần khi rao bán? NFT có bị chuyển cho sàn lúc đó không?**

> Nếu sàn chưa có quyền, ví xác nhận giao dịch `approve` trước. Sau đó ví xác nhận `listItem` để ghi giá và trạng thái mở bán. Marketplace nhận quyền thực hiện chuyển token khi mua. Trong thời gian rao bán, `ownerOf` vẫn trỏ tới ví người bán.

**17. Nếu hai người cùng bấm mua hoặc người bán đã chuyển NFT sang ví khác?**

> Chuỗi thực thi các giao dịch theo thứ tự. Lần mua thành công vô hiệu hóa listing. Giao dịch đến sau sẽ kiểm tra lại trạng thái. Nếu NFT đã đổi chủ hoặc người bán thu hồi quyền chuyển thì hợp đồng cũng kiểm tra lại quyền sở hữu và quyền chuyển trước khi mua.

**18. Giá 0.001 ETH thì ai trả gì?**

> Với mặc định trong mã là 2,5%, trong `0.001 ETH` giá bán có `0.000025 ETH` phí sàn, người bán nhận `0.000975 ETH`. Người mua còn trả gas của giao dịch. Hợp đồng tính giá và phí bằng wei, còn giao diện hiển thị theo ETH.

**19. Trình duyệt gửi một `txHash` thì backend tin luôn à?**

> Backend dùng RPC đọc biên nhận giao dịch thành công trên chain. Khi xác nhận mint, API kiểm tra giao dịch thuộc ví liên kết, đúng hợp đồng, có event mint và khớp URI metadata. Sau đó backend mới ghi token ID cho tác phẩm. Khi đồng bộ niêm yết hoặc mua bán, API cũng đối chiếu sự kiện và token tương ứng.

**20. Vì sao MetaMask báo giao dịch thành công mà web chưa đổi chủ?**

> Xác nhận trên chain và cập nhật dữ liệu hiển thị là hai bước. RPC hoặc quá trình đọc sự kiện có thể chậm. Em lấy mã giao dịch để kiểm tra explorer, rồi dùng đồng bộ lại nếu giao diện có nút. Khi cần xác định chủ của NFT, em đối chiếu `ownerOf` trên contract.

**21. Người mua NFT có quyền tác giả của bức tranh không?**

> Người mua nhận quyền sở hữu token. Quyền sử dụng ảnh hoặc quyền tác giả còn tùy giấy phép hay thỏa thuận với tác giả. Trên dữ liệu ứng dụng, tài khoản tác giả và tài khoản chủ sở hữu được lưu bằng hai quan hệ riêng.

**22. Kiểm duyệt được thực thi ở API hay ở smart contract?**

> KRYPT kiểm tra ảnh trước khi cho đăng và trước khi cho xác nhận mint qua ứng dụng. Hợp đồng `ArtNFT` hiện có hàm `mintArtwork` công khai. Đây là giới hạn của thiết kế hiện tại nếu muốn chính sách kiểm duyệt cũng được thực thi ở tầng hợp đồng. Một hướng thiết kế tiếp theo là chỉ chấp nhận mint có ủy quyền hợp lệ của hệ thống.

[ArtNFT](../smart_contract/contracts/ArtNFT.sol) · [ArtMarketplace](../smart_contract/contracts/ArtMarketplace.sol) · [API đồng bộ](../backend/src/modules/artworks/artworks.controller.ts) · [Chain sync](../backend/src/modules/artworks/chainSync.ts)

## Trợ lý, kiểm thử và mở rộng

**23. Em tự huấn luyện AI hay dùng mô hình có sẵn?**

> Em tích hợp mô hình có sẵn qua Groq. Backend truy xuất tối đa bốn mục liên quan trong tài liệu dự án theo từ khóa rồi gửi kèm câu hỏi. Đó là RAG. Cách này cung cấp ngữ cảnh của KRYPT, nhưng câu trả lời vẫn cần được đối chiếu với tài liệu khi có sai sót.

**24. Nếu trợ lý hoặc RPC dừng hoạt động, web xử lý ra sao?**

> Trợ lý báo lỗi riêng, trong khi các luồng web khác vẫn được phục vụ theo tình trạng dịch vụ của chúng. RPC của ví và RPC backend là hai đường kết nối riêng. Backend có RPC dự phòng cho những lỗi phù hợp. Nếu đã gửi giao dịch, em kiểm tra mã giao dịch trên explorer trước khi thao tác lại.

**25. Em kiểm thử chức năng mua bán bằng cách nào?**

> Em dùng Hardhat để kiểm thử contract, ví dụ mua hợp lệ, cập nhật chủ sở hữu, thu phí và từ chối người bán tự mua. API có bộ kiểm thử xác thực, đồng bộ RPC và các luồng khác. Demo production bổ sung một lượt thử đầy đủ qua MetaMask thật trên Sepolia với hai ví.

**26. Nếu phải mở rộng, em ưu tiên phần nào?**

> Em đo trước độ trễ API, số kết nối database và tỷ lệ lỗi RPC. Ví dụ khi tăng số backend instance, em chuyển nonce đang lưu trong bộ nhớ process sang kho dùng chung có thời hạn. Với lượng ảnh lớn, em đo chi phí so pHash rồi cân nhắc tối ưu tra cứu fingerprint trước khi thay toàn bộ cách kiểm tra.

[Groq](../backend/src/modules/assistant/groq.ts) · [RPC](../backend/src/config/rpcProvider.ts) · [Test contract](../smart_contract/test/ArtMarketplace.test.ts) · [Phương án mở rộng](../SCALE.md)

## Ba thao tác nên tập trước nếu thầy yêu cầu làm ngay

| Thầy yêu cầu | Em mở và chỉ vào |
| --- | --- |
| “Cho thầy xem đăng nhập gửi gì và API cấp gì” | Mở `WalletAuthForm.jsx`, tìm `signInFirebase`, rồi mở `firebase-auth.controller.ts` và `auth.service.ts`. Vẽ luồng Firebase → Express → phiên KRYPT. |
| “Chứng minh NFT đã sang tay” | Mở chi tiết tác phẩm và giao dịch Sepolia. Đối chiếu mã token, ví A, ví B và trạng thái trên web. |
| “Chỉ chỗ kiểm tra người mua và tính phí” | Mở `ArtMarketplace.sol`, tìm `buyItem`, chỉ điều kiện listing, người mua, quyền chuyển, công thức chia phí và lời gọi chuyển token. |

Xem thêm [Kiến thức theo từng chức năng](Kien-thuc-van-dap.md) và [kịch bản quay](Kich-ban-demo-production.md).
