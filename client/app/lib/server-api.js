import { cache } from "react";
import { assetUrl } from "../../src/utils/api";
const backendOrigin = (process.env.BACKEND_API_URL || "http://127.0.0.1:4002").replace(/\/$/, "");

// Memoize within a render, including metadata, even with an explicit deadline.
export const getApiResult = cache(async (path, revalidate = 0) => {
  try {
    const response = await fetch(`${backendOrigin}/api${path}`, {
      ...(revalidate > 0 ? { next: { revalidate } } : { cache: "no-store" }),
      signal: AbortSignal.timeout(12000),
    });
    return { status: response.status, data: await response.json().catch(() => null) };
  } catch { return { status: 0, data: null }; }
});
export async function getApiData(path, revalidate = 0) {
  const result = await (revalidate ? getApiResult(path, revalidate) : getApiResult(path));
  return result.status >= 200 && result.status < 300 ? result.data : null;
}

export function getArtworkImage(uri) {
  return assetUrl(uri) || null;
}
