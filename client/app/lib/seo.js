export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || null;
export const siteName = "KRYPT";

export function absoluteUrl(path) {
  return siteUrl ? new URL(path, `${siteUrl}/`).toString() : null;
}

export function publicImage(uri) {
  if (!uri) return null;
  if (uri.startsWith("ipfs://")) return `https://ipfs.io/ipfs/${uri.slice(7)}`;
  if (/^https:\/\//i.test(uri) && !/localhost|127\.0\.0\.1/i.test(uri)) return uri;
  return null;
}

export function jsonLd(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
