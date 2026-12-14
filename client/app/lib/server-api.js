const backendOrigin = (process.env.BACKEND_API_URL || "http://127.0.0.1:4002").replace(/\/$/, "");

export async function getApiData(path) {
  try {
    const response = await fetch(`${backendOrigin}/api${path}`, { cache: "no-store" });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function getApiResult(path) {
  try {
    const response = await fetch(`${backendOrigin}/api${path}`, { cache: "no-store" });
    return { status: response.status, data: await response.json().catch(() => null) };
  } catch { return { status: 0, data: null }; }
}

export function getArtworkImage(uri) {
  if (!uri) return null;
  if (uri.startsWith("/")) return `${(process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "")}${uri}`;
  if (uri.startsWith("ipfs://")) return `https://ipfs.io/ipfs/${uri.slice(7)}`;
  return uri;
}
