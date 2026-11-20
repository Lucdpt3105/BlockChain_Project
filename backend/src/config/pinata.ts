import pinataSDK from "@pinata/sdk";
import fs from "fs";
import path from "path";
import crypto from "crypto";

const pinataApiKey = process.env.PINATA_API_KEY;
const pinataSecretApiKey = process.env.PINATA_SECRET_API_KEY;

let pinataClient: any = null;

if (pinataApiKey && pinataSecretApiKey && pinataApiKey !== "your_pinata_api_key") {
  try {
    pinataClient = new (pinataSDK as any)(pinataApiKey, pinataSecretApiKey);
    console.log("[Pinata] Pinata IPFS client initialized with provided credentials.");
  } catch (err) {
    console.warn("[Pinata] Failed to initialize Pinata client, falling back to local IPFS simulator.", err);
  }
} else {
  console.log("[Pinata] No Pinata credentials provided. Running in Local IPFS Simulator mode ($0 Free/Offline).");
}

/**
 * Tải file ảnh gốc lên IPFS qua Pinata (hoặc giả lập local nếu chưa có key)
 */
export async function uploadFileToIPFS(filePath: string, originalName: string): Promise<string> {
  if (pinataClient) {
    try {
      const readableStreamForFile = fs.createReadStream(filePath);
      const options = {
        pinataMetadata: {
          name: originalName,
        },
        pinataOptions: {
          cidVersion: 0 as const,
        },
      };
      const result = await pinataClient.pinFileToIPFS(readableStreamForFile, options);
      return result.IpfsHash;
    } catch (error) {
      console.error("[Pinata] Error uploading file to Pinata IPFS, using mock fallback:", error);
    }
  }

  // Local IPFS Simulator: Tạo mã CID dựa trên nội dung file SHA-256
  const fileBuffer = fs.readFileSync(filePath);
  const hash = crypto.createHash("sha256").update(fileBuffer).digest("hex");
  const simulatedCid = `QmSimulatedArtworkFile${hash.substring(0, 32)}`;

  // Lưu file vào thư mục giả lập IPFS để có thể xem lại
  const mockDir = path.resolve(process.cwd(), "uploads", "ipfs_mock");
  if (!fs.existsSync(mockDir)) {
    fs.mkdirSync(mockDir, { recursive: true });
  }
  fs.copyFileSync(filePath, path.join(mockDir, `${simulatedCid}-${originalName}`));

  console.log(`[IPFS Simulator] File pinned locally with CID: ${simulatedCid}`);
  return simulatedCid;
}

/**
 * Tải file Metadata JSON chuẩn ERC-721 lên IPFS
 */
export async function uploadJSONToIPFS(metadata: Record<string, any>, name: string): Promise<string> {
  if (pinataClient) {
    try {
      const options = {
        pinataMetadata: {
          name: `${name}_metadata.json`,
        },
        pinataOptions: {
          cidVersion: 0 as const,
        },
      };
      const result = await pinataClient.pinJSONToIPFS(metadata, options);
      return result.IpfsHash;
    } catch (error) {
      console.error("[Pinata] Error uploading JSON to Pinata IPFS, using mock fallback:", error);
    }
  }

  // Local IPFS Simulator cho JSON metadata
  const jsonStr = JSON.stringify(metadata, null, 2);
  const hash = crypto.createHash("sha256").update(jsonStr).digest("hex");
  const simulatedCid = `QmSimulatedMetadata${hash.substring(0, 34)}`;

  const mockDir = path.resolve(process.cwd(), "uploads", "ipfs_mock");
  if (!fs.existsSync(mockDir)) {
    fs.mkdirSync(mockDir, { recursive: true });
  }
  fs.writeFileSync(path.join(mockDir, `${simulatedCid}.json`), jsonStr, "utf8");

  console.log(`[IPFS Simulator] Metadata JSON pinned locally with CID: ${simulatedCid}`);
  return simulatedCid;
}
