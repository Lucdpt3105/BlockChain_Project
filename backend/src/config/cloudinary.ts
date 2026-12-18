import { createHash } from "crypto";
import sharp from "sharp";

function credentials() {
  const raw = process.env.CLOUDINARY_URL;
  if (!raw) throw new Error("Cloudinary chưa được cấu hình.");
  const url = new URL(raw);
  if (url.protocol !== "cloudinary:" || !url.username || !url.password || !url.hostname) throw new Error("CLOUDINARY_URL không hợp lệ.");
  return { cloud: url.hostname, key: decodeURIComponent(url.username), secret: decodeURIComponent(url.password) };
}

export async function uploadAvatar(userId: string, bytes: Buffer) {
  const { cloud, key, secret } = credentials();
  const image = await sharp(bytes, { limitInputPixels: 16_000_000 }).rotate().resize(512, 512, { fit: "cover", position: "attention" }).webp({ quality: 85 }).toBuffer();
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `krypt/avatars/${userId}`;
  const publicId = createHash("sha256").update(image).digest("hex").slice(0, 24);
  const signature = createHash("sha1").update(`folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${secret}`).digest("hex");
  const body = new FormData();
  body.set("file", new Blob([new Uint8Array(image)], { type: "image/webp" }), "avatar.webp");
  body.set("api_key", key);
  body.set("timestamp", String(timestamp));
  body.set("folder", folder);
  body.set("public_id", publicId);
  body.set("signature", signature);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`, { method: "POST", body, signal: AbortSignal.timeout(30000) });
  const result: any = await response.json();
  if (!response.ok || !result.secure_url || !result.public_id?.startsWith(`${folder}/`)) throw new Error("Không tải được avatar lên Cloudinary.");
  return String(result.secure_url);
}

export async function listAvatars(userId: string, cursor?: string) {
  const { cloud, key, secret } = credentials();
  const url = new URL(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/resources/image/upload`);
  url.searchParams.set("prefix", `krypt/avatars/${userId}/`);
  url.searchParams.set("max_results", "30");
  if (cursor) url.searchParams.set("next_cursor", cursor);
  const response = await fetch(url, { headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("Không đọc được thư viện ảnh Cloudinary.");
  const result: any = await response.json();
  return { images: (result.resources || []).map((item: { secure_url: string; public_id: string }) => ({ url: item.secure_url, id: item.public_id })), nextCursor: result.next_cursor || null };
}
