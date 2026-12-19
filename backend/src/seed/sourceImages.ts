import { promises as fs } from "fs";
import os from "os";
import path from "path";
import sharp from "sharp";
import sources from "./sources.json";
import { prisma } from "../config/prisma";
import { uploadAvatar } from "../config/cloudinary";

export const artworkSources = sources.artworks;
export const avatarSources = sources.avatars;
export const seedThemes = [
  { slug: "thien-nhien", name: "Thiên nhiên", description: "Tranh phong cảnh và thiên nhiên." },
  { slug: "tinh-vat", name: "Tĩnh vật", description: "Tranh tĩnh vật và đồ vật." },
  { slug: "chan-dung", name: "Chân dung", description: "Hội họa chân dung." },
  { slug: "kien-truc", name: "Kiến trúc", description: "Tranh kiến trúc và đô thị." },
  { slug: "hoa-la", name: "Hoa lá", description: "Tranh hoa và thực vật." },
  { slug: "hoi-hoa", name: "Hội họa", description: "Tác phẩm hội họa từ bộ sưu tập bảo tàng." },
];

export function artworkTheme(index: number) {
  const themes: Record<string, number> = { landscape: 0, "still life": 1, portrait: 2, city: 3, flowers: 4, painting: 5 };
  return seedThemes[themes[artworkSource(index).theme] ?? 5];
}

export function artworkSource(index: number) {
  const source = artworkSources[index];
  if (!source) throw new Error(`Only ${artworkSources.length} distinct sourced paintings are available.`);
  return source;
}

export function sourceDescription(index: number) {
  const source = artworkSource(index);
  return `${source.title} — ${source.artist}, ${source.date}. ${source.medium}.\nBản trưng bày demo từ ${source.institution}; ${source.license}.\nNguồn: ${source.sourceUrl}\nTài khoản đăng là hồ sơ demo, không phải tác giả gốc.`;
}

export function sourceMetadata(index: number) {
  const source = artworkSource(index);
  return { creator: source.artist, date: source.date, source: source.sourceUrl, license: source.license, institution: source.institution };
}

export function avatarBio(index: number) {
  const source = avatarSources[index % avatarSources.length];
  return `Hồ sơ demo ArtMarket. Ảnh chân dung minh họa: ${source.person} (không phải tài khoản thật của nghệ sĩ). Ảnh: ${source.photographer}; ${source.license}. Nguồn: ${source.sourceUrl}`;
}

// Fetch only URLs pinned in the checked-in public-domain manifest. No random images.
let nextDownload = 0;
async function fetchSeedImage(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    await new Promise(resolve => setTimeout(resolve, Math.max(0, nextDownload - Date.now())));
    nextDownload = Date.now() + 1500;
    const response = await fetch(url, {
      headers: { "User-Agent": "ArtMarketDemo/1.0 (public-domain educational seed)" },
      signal: AbortSignal.timeout(30000),
    });
    if (![429, 502, 503, 504].includes(response.status) || attempt >= 4) return response;
    const retryAfter = response.headers.get("retry-after");
    const seconds = retryAfter === null ? NaN : Number(retryAfter);
    const serverWait = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter || "") - Date.now();
    const wait = Math.max(2000 * 2 ** attempt, Number.isFinite(serverWait) ? serverWait : 0);
    // Do not hold a seed process indefinitely when the host requests a long cooldown.
    if (wait > 60_000) return response;
    await response.body?.cancel();
    nextDownload = Date.now() + wait;
    console.warn(`[Seed download] HTTP ${response.status}; retry ${attempt + 1}/4 in ${Math.ceil(wait / 1000)}s.`);
  }
}

export async function downloadSeedImage(url: string, destination: string, avatar = false) {
  if (![...artworkSources, ...avatarSources].some(source => source.imageUrl === url)) throw new Error("Image URL is not in the seed source manifest.");
  // Wikimedia originals can be huge; request a thumbnail for small demo avatars.
  let downloadUrl = url;
  const parsed = new URL(url);
  if (avatar && parsed.hostname === "upload.wikimedia.org" && parsed.pathname.startsWith("/wikipedia/commons/") && !parsed.pathname.includes("/thumb/")) {
    const filename = parsed.pathname.slice(parsed.pathname.lastIndexOf("/") + 1);
    parsed.pathname = parsed.pathname.replace("/wikipedia/commons/", "/wikipedia/commons/thumb/") + `/330px-${filename}`;
    downloadUrl = parsed.toString();
  }
  const response = await fetchSeedImage(downloadUrl);
  if (!response.ok || !response.body) throw new Error(`Cannot download seed image (${response.status}): ${url}. Retry the seed later.`);
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 12 * 1024 * 1024) {
      throw new Error(`Seed image exceeds 12 MiB: ${url}`);
    }
    chunks.push(Buffer.from(chunk));
  }
  const image = sharp(Buffer.concat(chunks), { limitInputPixels: 40_000_000 }).rotate();
  await (avatar ? image.resize(320, 320, { fit: "cover", position: "attention" }) : image.resize(1600, 1600, { fit: "inside", withoutEnlargement: true }))
    .png().toFile(destination);
}

export async function ensureSeedAvatar(user: { id: string; avatarUrl: string | null }, index: number) {
  if (user.avatarUrl?.startsWith("https://res.cloudinary.com/")) return;
  // Only migrate seeded IPFS portraits. Preserve any URL a user or admin set manually.
  if (user.avatarUrl && !user.avatarUrl.startsWith("ipfs://")) return;
  const source = avatarSources[index % avatarSources.length];
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "artmarket-avatar-"));
  try {
    const file = path.join(temp, "portrait.png");
    await downloadSeedImage(source.imageUrl, file, true);
    const avatarUrl = await uploadAvatar(user.id, await fs.readFile(file));
    await prisma.user.updateMany({ where: { id: user.id, avatarUrl: user.avatarUrl }, data: { avatarUrl } });
  } finally { await fs.rm(temp, { recursive: true, force: true }); }
}

/** Move only accounts marked and named by the demo seeds. */
export async function migrateDemoAvatarsToCloudinary() {
  const users = await prisma.user.findMany({
    where: { OR: [
      { username: { startsWith: "ArtMarket Demo " }, bio: { startsWith: "Hồ sơ demo ArtMarket." } },
      { username: { startsWith: "ArtMarket Demo " }, bio: "Hồ sơ mẫu cho bộ sưu tập trưng bày ArtMarket." },
      { username: { startsWith: "Nghệ sĩ mẫu " }, bio: { startsWith: "Hồ sơ demo ArtMarket." } },
      { username: { startsWith: "Nghệ sĩ mẫu " }, bio: "Hồ sơ mẫu cho bộ sưu tập trưng bày ArtMarket." },
    ] },
    select: { id: true, username: true, avatarUrl: true }, orderBy: { username: "asc" },
  });
  let migrated = 0, skipped = 0;
  for (const user of users) {
    const match = (user.username || "").match(/^(?:ArtMarket Demo |Nghệ sĩ mẫu )(\d+)$/);
    if (!match) { skipped++; continue; }
    const index = Number(match[1]) - 1;
    if (user.avatarUrl?.startsWith("https://res.cloudinary.com/")) { skipped++; continue; }
    if (user.avatarUrl && !user.avatarUrl.startsWith("ipfs://")) { skipped++; continue; }
    await ensureSeedAvatar(user, index);
    migrated++;
  }
  return { found: users.length, migrated, skipped };
}
