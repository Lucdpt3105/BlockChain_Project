import "dotenv/config";
import pinataSDK from "@pinata/sdk";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { finished } from "stream/promises";

const key = process.env.PINATA_API_KEY;
const secret = process.env.PINATA_SECRET_API_KEY;
const client = key && secret && key !== "your_pinata_api_key" ? new (pinataSDK as any)(key, secret) : null;
const localDir = path.resolve(process.cwd(), "uploads", "local");
const base = (process.env.PUBLIC_API_URL || "http://127.0.0.1:4000").replace(/\/$/, "");
function requireLocal() {
  if (process.env.NODE_ENV === "production" || process.env.STORAGE_MODE !== "local") {
    throw new Error("Configure Pinata credentials, or explicitly set STORAGE_MODE=local for local development.");
  }
  fs.mkdirSync(localDir, { recursive: true });
}
// Return a real retrievable URI. Local files are explicitly HTTP, never fake IPFS CIDs.
export async function uploadFileToIPFS(filePath: string, name: string): Promise<string> {
  if (client) {
    const file = await fs.promises.open(filePath, "r");
    const stream = file.createReadStream();
    // Observe errors immediately and finish closing before the caller removes its temp file.
    const closed = finished(stream, { cleanup: true }).catch(() => undefined);
    try {
      const result = await client.pinFileToIPFS(stream, {
        pinataMetadata: { name: name.trim() || path.basename(filePath) },
      });
      return `ipfs://${result.IpfsHash}`;
    } finally {
      stream.destroy();
      await closed;
    }
  }
  requireLocal();
  const hash = crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
  const filename = `${hash}${path.extname(filePath).toLowerCase()}`;
  fs.copyFileSync(filePath, path.join(localDir, filename));
  return `${base}/uploads/local/${filename}`;
}
export async function uploadJSONToIPFS(metadata: Record<string, any>, name: string): Promise<string> {
  if (client) {
    const result = await client.pinJSONToIPFS(metadata, { pinataMetadata: { name } });
    return `ipfs://${result.IpfsHash}`;
  }
  requireLocal();
  const json = JSON.stringify(metadata);
  const filename = `${crypto.createHash("sha256").update(json).digest("hex")}.json`;
  fs.writeFileSync(path.join(localDir, filename), json);
  return `${base}/uploads/local/${filename}`;
}
