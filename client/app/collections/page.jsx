import Link from "next/link";
import { getApiData } from "../lib/server-api";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bộ sưu tập nghệ sĩ" };

export default async function CollectionsPage() {
  const data = await getApiData("/collections");
  const collections = data?.collections || [];
  return (
    <main className="content-width editorial-page mx-auto max-w-6xl px-5">
      <p className="section-index">KHÔNG GIAN SÁNG TẠO</p>
      <h1>Bộ sưu tập nghệ sĩ</h1>
      <p className="page-intro">Các bộ sưu tập do nghệ sĩ ArtMarket tuyển chọn.</p>
      {collections.length ? (
        <div className="collection-list">
          {collections.map((collection) => (
            <Link className="collection-card" href={`/collections/${collection.id}`} key={collection.id}>
              <span className="section-index">{collection._count?.artworks || 0} TÁC PHẨM</span>
              <h2>{collection.name}</h2>
              <p>{collection.description || "Bộ sưu tập trên ArtMarket."}</p>
              <small>{collection.owner?.username || collection.owner?.walletAddress}</small>
            </Link>
          ))}
        </div>
      ) : <p className="page-state">Chưa có bộ sưu tập nào được tạo.</p>}
    </main>
  );
}
