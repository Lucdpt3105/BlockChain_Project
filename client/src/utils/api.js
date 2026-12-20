const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
const ipfsGateways = [...new Set([
  process.env.NEXT_PUBLIC_IPFS_GATEWAY || "https://gateway.pinata.cloud/ipfs/",
  "https://ipfs.io/ipfs/",
])].map(url => `${url.replace(/\/+$/, "")}/`);
export const assetUrl = (uri) => uri?.startsWith("/") ? `${base}${uri}` : uri?.startsWith("ipfs://") ? `${ipfsGateways[0]}${uri.slice(7).replace(/^ipfs\//, "")}` : uri;
export const assetCandidates = (...uris) => [...new Set(uris.filter(uri => typeof uri === "string" && uri.trim()).flatMap(value => {
  const uri = value.trim();
  if (uri.startsWith("ipfs://")) return ipfsGateways.map(gateway => `${gateway}${uri.slice(7).replace(/^ipfs\//, "")}`);
  // Stored HTTP gateway URLs must be able to use the same fallback as ipfs://.
  try {
    const url = new URL(uri);
    const trustedGateway = ipfsGateways.some(gateway => url.origin === new URL(gateway).origin);
    const path = /^\/ipfs\/(.+)/.exec(url.pathname)?.[1];
    if (trustedGateway && path) return [uri, ...ipfsGateways.map(gateway => `${gateway}${path}${url.search}`)];
  } catch { /* Relative upload paths are normalized below. */ }
  return [assetUrl(uri)];
}))];
// Only send allow-listed hosts through Next's optimizer. Other existing URLs
// still render directly instead of raising an invalid image-host error.
export function canOptimizeAsset(source) {
  if (source?.startsWith("/") && !source.startsWith("//")) return true;
  try {
    const url = new URL(source);
    if (url.protocol === "https:" && url.hostname === "ipfs.io" && !url.port) return true;
    const gateway = new URL(ipfsGateways[0]);
    if (url.origin === gateway.origin && url.pathname.startsWith(gateway.pathname)) return true;
    return Boolean(base && url.origin === new URL(base).origin);
  } catch { return false; }
}

export async function api(path, { token, body, timeoutMs, ...options } = {}) {
  const form = body instanceof FormData;
  const deadline = AbortSignal.timeout(timeoutMs ?? (options.method && options.method !== "GET" ? 120000 : 15000));
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;
  const response = await fetch(`${base}/api${path}`, {
    ...options,
    signal,
    headers: { ...(body && !form ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? form ? body : JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(error => { if (signal.aborted) throw signal.reason || error; return {}; });
  if (!response.ok) {
    const error = new Error(data.error || "Không kết nối được máy chủ. Hãy thử lại.");
    error.status = response.status;
    error.quota = data.quota;
    throw error;
  }
  return data;
}
