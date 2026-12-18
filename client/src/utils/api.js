const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
const ipfsGateways = [...new Set([
  process.env.NEXT_PUBLIC_IPFS_GATEWAY || "https://gateway.pinata.cloud/ipfs/",
  "https://ipfs.io/ipfs/",
])].map(url => `${url.replace(/\/+$/, "")}/`);
export const assetUrl = (uri) => uri?.startsWith("/") ? `${base}${uri}` : uri?.startsWith("ipfs://") ? `${ipfsGateways[0]}${uri.slice(7).replace(/^ipfs\//, "")}` : uri;
export const assetCandidates = (...uris) => [...new Set(uris.filter(Boolean).flatMap(uri =>
  uri.startsWith("ipfs://") ? ipfsGateways.map(gateway => `${gateway}${uri.slice(7).replace(/^ipfs\//, "")}`) : [assetUrl(uri)]
))];
export async function api(path, { token, body, ...options } = {}) {
  const form = body instanceof FormData;
  const response = await fetch(`${base}/api${path}`, {
    ...options,
    headers: { ...(body && !form ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? form ? body : JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Không kết nối được máy chủ. Hãy thử lại.");
    error.status = response.status;
    throw error;
  }
  return data;
}
