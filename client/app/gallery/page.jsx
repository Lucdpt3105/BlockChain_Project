import { getApiData } from "../lib/server-api";
import GalleryExplorer from "../../src/components/GalleryExplorer";
import "../../src/gallery-evolution.css";

export const metadata = { title: "Gallery — Khám phá tác phẩm" };
const ITEMS_PER_PAGE = 12;

export default async function GalleryPage({ searchParams }) {
  const params = await searchParams;
  const query = new URLSearchParams({ page: String(Math.max(1, Math.floor(Number(params.page) || 1))), limit: String(ITEMS_PER_PAGE) });
  for (const key of ["search", "category", "kind"]) if (typeof params[key] === "string") query.set(key, params[key].slice(0, 200));
  const data = await getApiData(`/artworks?${query}`, 30);
  if (!data) throw new Error("Không tải được Gallery. Vui lòng thử lại.");
  const navigationParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : [value]) if (typeof item === "string") navigationParams.append(key, item);
  }
  return <GalleryExplorer artworks={data.artworks || []} pagination={data} filters={Object.fromEntries(query)} queryString={navigationParams.toString()} />;
}
