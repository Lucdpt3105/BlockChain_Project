import fs from "fs/promises";
import path from "path";

export async function readArtworkAttributes(uri: string | null): Promise<{ name: string; value: string }[]> {
  if (!uri) return [];
  try {
    let metadata: any;
    const localName = new URL(uri).pathname.match(/^\/uploads\/local\/([a-f0-9]{64}\.json)$/i)?.[1];
    if (localName) metadata = JSON.parse(await fs.readFile(path.resolve(process.cwd(), "uploads", "local", localName), "utf8"));
    else if (/^ipfs:\/\/[a-z0-9]+$/i.test(uri)) {
      const response = await fetch(`https://ipfs.io/ipfs/${uri.slice(7)}`, { signal: AbortSignal.timeout(3500) });
      if (!response.ok) return [];
      metadata = await response.json();
    } else return [];
    if (!Array.isArray(metadata?.attributes)) return [];
    return metadata.attributes.slice(0, 30).flatMap((item: any) => {
      const name = item?.trait_type;
      const value = item?.value;
      return typeof name === "string" && (typeof value === "string" || typeof value === "number")
        ? [{ name: name.slice(0, 80), value: String(value).slice(0, 160) }] : [];
    });
  } catch { return []; }
}
