const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
export const assetUrl = (uri) => uri?.startsWith("/") ? `${base}${uri}` : uri?.startsWith("ipfs://") ? `https://ipfs.io/ipfs/${uri.slice(7)}` : uri;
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
