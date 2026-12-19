import { getApiData } from "../lib/server-api";
import GalleryExplorer from "../../src/components/GalleryExplorer";
import "../../src/gallery-evolution.css";

export const metadata = { title: "Gallery — Khám phá tác phẩm" };

export default async function GalleryPage({ searchParams }) {
  const params = await searchParams;
  const query = new URLSearchParams({ page: String(Math.max(1, Math.floor(Number(params.page) || 1))), limit: "12" });
  for (const key of ["search", "category", "kind"]) if (typeof params[key] === "string") query.set(key, params[key].slice(0, 200));
  const data = await getApiData(`/artworks?${query}`, 30);
  if (!data) throw new Error("Không tải được Gallery. Vui lòng thử lại.");
  return <GalleryExplorer artworks={data.artworks || []} pagination={data} filters={Object.fromEntries(query)} />;
}
