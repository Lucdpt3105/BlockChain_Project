import { getApiData } from "../lib/server-api";
import GalleryExplorer from "../../src/components/GalleryExplorer";
import "../../src/gallery-evolution.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gallery — Khám phá tác phẩm" };

export default async function GalleryPage() {
  const data = await getApiData("/artworks");
  return <GalleryExplorer artworks={data?.artworks || []} />;
}
