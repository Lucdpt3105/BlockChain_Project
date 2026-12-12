import "dotenv/config";
import fs from "fs";
import path from "path";
import { prisma } from "../src/config/prisma";
import { ALGORITHM_VERSION, fingerprint } from "../src/modules/artworks/verification";

const privateDir = path.resolve(process.cwd(), "private-uploads", "backfill");
const localDir = path.resolve(process.cwd(), "uploads", "local");
const gateway = (process.env.IPFS_GATEWAY || "https://ipfs.io/ipfs/").replace(/\/$/, "") + "/";

async function sourceBytes(uri: string): Promise<Buffer> {
  if (uri.startsWith("ipfs://")) {
    const cid = uri.slice(7);
    if (!/^[a-zA-Z0-9]{46,100}$/.test(cid)) throw new Error("CID không hợp lệ");
    const response = await fetch(gateway + cid, { signal: AbortSignal.timeout(15000) });
    if (!response.ok || Number(response.headers.get("content-length") || 0) > 25 * 1024 * 1024) throw new Error("Không tải được ảnh IPFS");
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 25 * 1024 * 1024) throw new Error("Ảnh vượt 25 MB");
    return bytes;
  }
  const parsed = new URL(uri);
  if (!["127.0.0.1", "localhost"].includes(parsed.hostname) || !parsed.pathname.startsWith("/uploads/local/")) throw new Error("Nguồn ảnh không được cho phép");
  const filename = path.basename(parsed.pathname);
  if (filename !== parsed.pathname.slice("/uploads/local/".length)) throw new Error("Đường dẫn ảnh không hợp lệ");
  return fs.promises.readFile(path.join(localDir, filename));
}

async function main() {
  await fs.promises.mkdir(privateDir, { recursive: true });
  await fs.promises.writeFile(path.join(privateDir, "errors.jsonl"), "");
  const artworks = await prisma.artwork.findMany({ select: { id: true, originalIpfsCid: true, fingerprint: { select: { algorithmVersion: true } } } });
  for (const artwork of artworks) {
    if (artwork.fingerprint?.algorithmVersion === ALGORITHM_VERSION) continue;
    const filename = path.join(privateDir, artwork.id);
    try {
      await fs.promises.writeFile(filename, await sourceBytes(artwork.originalIpfsCid));
      const fp = await fingerprint(filename);
      await prisma.artworkFingerprint.upsert({ where: { artworkId: artwork.id }, create: { artworkId: artwork.id, sha256: fp.sha256, pHash: fp.pHash, algorithmVersion: fp.algorithmVersion }, update: { sha256: fp.sha256, pHash: fp.pHash, algorithmVersion: fp.algorithmVersion } });
      process.stdout.write(`OK ${artwork.id}\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Lỗi không xác định";
      await fs.promises.appendFile(path.join(privateDir, "errors.jsonl"), JSON.stringify({ artworkId: artwork.id, message, at: new Date().toISOString() }) + "\n");
      process.stderr.write(`Lỗi ${artwork.id}: ${message}\n`);
    } finally { await fs.promises.unlink(filename).catch(() => undefined); }
  }
}
main().finally(() => prisma.$disconnect());
