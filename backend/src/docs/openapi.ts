// Curated demo surface. Keep request shapes aligned with the controllers.
const error = { description: "Yêu cầu thất bại", content: { "application/json": { schema: { type: "object", properties: { error: { type: "string" } } } } } };
const json = (schema: object) => ({ required: true, content: { "application/json": { schema } } });
const object = (properties: object, required: string[] = []) => ({ type: "object", properties, ...(required.length ? { required } : {}) });
const text = { type: "string" };
const collectionProperties = {
  name: { type: "string", minLength: 3, maxLength: 80, example: "Sắc màu Sài Gòn" },
  description: { type: "string", maxLength: 500, example: "Bộ ảnh đường phố" },
  avatarUrl: { type: "string", nullable: true, maxLength: 2048 },
  coverImageUrl: { type: "string", nullable: true, maxLength: 2048 },
};
const paths: Record<string, Record<string, unknown>> = {};
function operation(method: string, path: string, tag: string, summary: string, authenticated = false, options: Record<string, unknown> = {}) {
  const parameters = [...path.matchAll(/\{(\w+)\}/g)].map(match => ({ name: match[1], in: "path", required: true, schema: text }));
  paths[path] ??= {};
  paths[path][method] = {
    tags: [tag], summary,
    operationId: `${method}_${path.replace(/[^a-zA-Z0-9]+/g, "_")}`,
    security: authenticated ? [{ bearerAuth: [] }] : [],
    ...(parameters.length ? { parameters } : {}),
    responses: { "200": { description: "Thành công", content: { "application/json": { schema: { type: "object" } } } }, ...(authenticated ? { "401": error, "403": error } : {}), "429": error, "500": error },
    ...options,
  };
}
const query = (name: string, schema: object) => ({ name, in: "query", schema });
const pagination = [query("page", { type: "integer", minimum: 1, default: 1 }), query("limit", { type: "integer", minimum: 1, maximum: 40, default: 12 }), query("search", text)];

operation("get", "/health", "System", "Kiểm tra tiến trình backend");
operation("get", "/ready", "System", "Kiểm tra kết nối PostgreSQL", false, { responses: { "200": { description: "Database sẵn sàng" }, "503": { description: "Database chưa sẵn sàng" } } });
operation("get", "/api/auth/nonce", "Auth", "Lấy nonce để ký đăng nhập SIWE", false, { description: "Đăng nhập ví cần ký SIWE bằng ví thật trên giao diện. Swagger không tự ký thay người dùng." });
operation("post", "/api/auth/firebase/exchange", "Auth", "Đổi Firebase ID token lấy JWT", false, { requestBody: json(object({ idToken: { type: "string", minLength: 100, maxLength: 10000 }, intent: { type: "string", enum: ["login", "register"] }, username: { type: "string", minLength: 3, maxLength: 40 } }, ["idToken"])) });
operation("post", "/api/auth/send-verification", "Auth", "Gửi email xác thực ArtKrypt", true, {
  description: "Dùng Firebase ID token trong header Authorization. Email được lấy từ tài khoản Firebase.",
  responses: { "200": { description: "Đã gửi email hoặc địa chỉ đã được xác thực" }, "401": error, "429": error, "503": error },
});
operation("post", "/api/auth/send-password-reset", "Auth", "Yêu cầu đặt lại mật khẩu ArtKrypt", false, {
  requestBody: json(object({ email: { type: "string", format: "email", maxLength: 254 } }, ["email"])),
  responses: { "202": { description: "Đã nhận yêu cầu, không tiết lộ tài khoản có tồn tại hay không" }, "400": error, "429": error },
});
operation("post", "/api/auth/email/prepare", "Auth", "Chuẩn bị xác thực email và liên kết tài khoản", false, { requestBody: json(object({ email: { type: "string", format: "email" } }, ["email"])), responses: { "202": { description: "Trả ticket để yêu cầu gửi email xác thực; chưa cấp phiên đăng nhập" }, "400": error, "429": error, "503": error } });
operation("post", "/api/auth/email/send", "Auth", "Gửi liên kết xác thực và đăng nhập ArtKrypt", false, {
  requestBody: json(object({ email: { type: "string", format: "email", maxLength: 254 }, ticket: { type: "string", minLength: 43, maxLength: 43 } }, ["email", "ticket"])),
  responses: { "200": { description: "Đã gửi email đến địa chỉ đã gắn với ticket" }, "400": error, "429": error, "503": error },
});
operation("post", "/api/auth/email/complete", "Auth", "Hoàn tất xác thực email; quay lại đăng nhập", false, { requestBody: json(object({ ticket: text, idToken: text }, ["ticket", "idToken"])) });
operation("post", "/api/auth/discord/authorize", "Auth", "Tạo URL đăng nhập Discord", false, { requestBody: json(object({ state: text }, ["state"])) });
operation("post", "/api/auth/discord/exchange", "Auth", "Đổi mã OAuth Discord lấy Firebase custom token", false, { requestBody: json(object({ code: text }, ["code"])) });
operation("post", "/api/auth/refresh", "Auth", "Đổi refresh token; token cũ chỉ dùng một lần", false, { requestBody: json(object({ refreshToken: text }, ["refreshToken"])) });
operation("post", "/api/auth/logout", "Auth", "Thu hồi refresh token", false, { requestBody: json(object({ refreshToken: text }, ["refreshToken"])), responses: { "204": { description: "Đã đăng xuất" }, "500": error } });
operation("get", "/api/users/me", "Users", "Thông tin tài khoản hiện tại", true);
operation("get", "/api/users/{walletAddress}", "Users", "Hồ sơ công khai theo địa chỉ ví");
operation("get", "/api/artworks", "Artworks", "Danh sách tác phẩm công khai");
operation("get", "/api/artworks/mine", "Artworks", "Tác phẩm của tài khoản hiện tại", true);
operation("get", "/api/artworks/{id}", "Artworks", "Chi tiết tác phẩm");
operation("get", "/api/collections", "Collections", "Danh sách bộ sưu tập", false, { parameters: [...pagination, query("nftOnly", { type: "string", enum: ["0", "1"], default: "0" })] });
operation("get", "/api/collections/mine", "Collections", "Bộ sưu tập của tôi", true);
operation("post", "/api/collections", "Collections", "Tạo bộ sưu tập", true, {
  requestBody: json(object(collectionProperties, ["name"])),
  responses: { "201": { description: "Đã tạo; trả về { success, collection }" }, "400": error, "401": error, "409": { description: "Tên bộ sưu tập đã tồn tại" }, "500": error },
});
operation("get", "/api/collections/{id}", "Collections", "Chi tiết bộ sưu tập", false, { parameters: [{ name: "id", in: "path", required: true, schema: text }, query("nftOnly", { type: "string", enum: ["0", "1"] })] });
operation("get", "/api/collections/{id}/manage", "Collections", "Tác phẩm trong bộ và tác phẩm có thể thêm (chủ bộ)", true);
operation("put", "/api/collections/{id}", "Collections", "Sửa bộ sưu tập (chủ bộ hoặc ADMIN)", true, { requestBody: json({ ...object(collectionProperties), minProperties: 1 }), responses: { "200": { description: "Đã cập nhật" }, "400": error, "401": error, "403": error, "404": error, "409": error, "500": error } });
operation("delete", "/api/collections/{id}", "Collections", "Xóa bộ sưu tập, giữ lại tác phẩm/NFT", true, { responses: { "204": { description: "Đã xóa bộ; tác phẩm được gỡ nhóm" }, "401": error, "403": error, "404": error, "500": error } });
operation("post", "/api/collections/{id}/artworks", "Collections", "Thêm tác phẩm do chính mình sáng tác", true, { requestBody: json(object({ artworkId: text }, ["artworkId"])), responses: { "200": { description: "Đã thêm" }, "400": error, "401": error, "403": error, "404": error, "409": error, "500": error } });
operation("delete", "/api/collections/{id}/artworks", "Collections", "Gỡ tác phẩm khỏi bộ", true, { requestBody: json(object({ artworkId: text }, ["artworkId"])), responses: { "204": { description: "Đã gỡ; giữ nguyên quyền sở hữu NFT" }, "400": error, "401": error, "403": error, "404": error, "500": error } });
operation("post", "/api/collections/images", "Collections", "Upload avatar/cover lên Cloudinary, JPG/PNG/WebP tối đa 4 MB", true, {
  requestBody: { required: true, content: { "multipart/form-data": { schema: object({ kind: { type: "string", enum: ["avatar", "cover"] }, image: { type: "string", format: "binary" } }, ["kind", "image"]) } } },
  responses: { "201": { description: "Đã lưu, trả về { success, url }" }, "400": error, "401": error, "413": error, "422": error, "429": error, "503": error },
});
operation("get", "/api/assistant/status", "Assistant", "Trạng thái nhà cung cấp AI");
operation("get", "/api/assistant/quota", "Assistant", "Lượt chat còn lại trong cửa sổ 24 giờ", true);
operation("post", "/api/assistant/chat", "Assistant", "Gửi câu hỏi (tối đa 3 lượt/24 giờ/tài khoản)", true, {
  requestBody: json(object({ message: { type: "string", minLength: 1, maxLength: 1200, example: "NFT trên sàn này là gì?" } }, ["message"])),
  responses: { "200": { description: "Câu trả lời và quota mới" }, "400": error, "401": error, "429": { description: "Hết quota hoặc quá nhiều yêu cầu; hết quota có Retry-After", headers: { "Retry-After": { schema: { type: "integer" }, description: "Số giây cần chờ (khi hết quota)" } } }, "503": { description: "AI chưa sẵn sàng; hoàn lượt nếu gọi thất bại" } },
});
operation("get", "/api/admin/overview", "Admin", "Thống kê quản trị (chỉ ADMIN)", true);

export const openapi = {
  openapi: "3.0.3",
  info: { title: "KRYPT API", version: "1.0.0", description: "API demo và kiểm thử: System, Auth, Users, Artworks, Collections, Assistant, Admin. Đây là các endpoint chính phục vụ demo, chưa mô tả toàn bộ API kiểm duyệt/social/on-chain. Chọn Authorize và dán access token (không thêm tiền tố Bearer). Try it out gọi API thật trên chính server đang mở; thao tác ghi cần tài khoản và dữ liệu thử nghiệm." },
  servers: [{ url: "/", description: "Backend đang mở Swagger" }],
  tags: ["System", "Auth", "Users", "Artworks", "Collections", "Assistant", "Admin"].map(name => ({ name })),
  components: { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } } },
  paths,
};
