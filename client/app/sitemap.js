import { getApiData } from "./lib/server-api";
import { absoluteUrl, siteUrl } from "./lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap() {
  if (!siteUrl) return [];
  const fixed = ["/", "/collections", "/about", "/how-it-works"].map(path => ({ url: absoluteUrl(path), changeFrequency: path === "/" ? "daily" : "monthly" }));
  const [artworks, collections] = await Promise.all([getApiData("/artworks"), getApiData("/collections?limit=40")]);
  const nft = (artworks?.artworks || []).filter(item => item.tokenId).map(item => ({ url: absoluteUrl(`/artworks/${item.id}`), lastModified: item.updatedAt ? new Date(item.updatedAt) : undefined, changeFrequency: "weekly" }));
  const sets = (collections?.collections || []).map(item => ({ url: absoluteUrl(`/collections/${item.id}`), lastModified: item.updatedAt ? new Date(item.updatedAt) : undefined, changeFrequency: "weekly" }));
  const artists = [...new Set((artworks?.artworks || []).map(item => item.artist?.walletAddress).filter(Boolean))].map(address => ({ url: absoluteUrl(`/artists/${address}`), changeFrequency: "weekly" }));
  return [...fixed, ...nft, ...sets, ...artists];
}
