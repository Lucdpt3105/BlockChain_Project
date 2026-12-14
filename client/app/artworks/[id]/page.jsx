import Link from "next/link";
import { notFound } from "next/navigation";
import { getApiData, getApiResult } from "../../lib/server-api";
import ArtworkDetail from "../../../src/components/ArtworkDetail";
import "../../../src/artwork-detail.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const data = await getApiData(`/artworks/${encodeURIComponent(id)}`);
  return { title: data?.artwork?.title || "Chi tiết tác phẩm", description: data?.artwork?.description || "Tác phẩm nghệ thuật trên KRYPT." };
}

export default async function ArtworkDetailPage({ params }) {
  const { id } = await params;
  const result = await getApiResult(`/artworks/${encodeURIComponent(id)}`);
  if (result.status === 404) notFound();
  if (!result.data?.artwork) return <main className="nft-detail-page nft-detail-error"><div className="content-width"><h1>Không tải được tác phẩm</h1><p>Máy chủ chưa phản hồi. Hãy thử lại.</p><Link href={`/artworks/${encodeURIComponent(id)}`} className="button primary">Thử lại</Link></div></main>;
  return <ArtworkDetail artwork={result.data.artwork} />;
}
