import Link from "next/link";
import { notFound } from "next/navigation";
import { getApiData } from "../../lib/server-api";

export const dynamic = "force-dynamic";

async function getCollection(id) {
  const data = await getApiData(`/collections/${encodeURIComponent(id)}`);
  return data?.collection || null;
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  const collection = await getCollection(id);
  return { title: collection?.name || "Bộ sưu tập" };
}

export default async function CollectionDetailPage({ params }) {
  const { id } = await params;
  const collection = await getCollection(id);
  if (!collection) notFound();
  return (
    <main className="content-width editorial-page mx-auto max-w-6xl px-5">
      <Link className="text-link" href="/collections">← Tất cả bộ sưu tập</Link>
      <p className="section-index">BỘ SƯU TẬP NGHỆ SĨ</p>
      <h1>{collection.name}</h1>
      <p className="page-intro">{collection.description || "Bộ sưu tập tác phẩm trên ArtMarket."}</p>
      <p className="owner">Tuyển chọn bởi {collection.owner?.username || collection.owner?.walletAddress}</p>
      {collection.artworks?.length ? (
        <div className="simple-artwork-list">
          {collection.artworks.map((artwork) => <Link href={`/artworks/${artwork.id}`} key={artwork.id}><span>{artwork.title}</span><span>{artwork.status}</span></Link>)}
        </div>
      ) : <p className="page-state">Bộ sưu tập chưa có tác phẩm.</p>}
    </main>
  );
}
