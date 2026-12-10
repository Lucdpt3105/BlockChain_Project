import Link from "next/link";
import { getApiData } from "../../lib/server-api";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bộ sưu tập ArtMarket" };

export default async function CollectionPage() {
  const data = await getApiData("/artworks");
  const artworks = data?.artworks || [];

  return (
    <main className="content-width editorial-page">
      <p className="section-index">MARKETPLACE</p>
      <h1>Tác phẩm đã mint</h1>
      {artworks.length ? <div className="simple-artwork-list">{artworks.map(item => <Link href={`/artworks/${item.id}`} key={item.id}><span>{item.title}</span><span>{item.status}</span></Link>)}</div> : <p className="page-state">Chưa có tác phẩm nào.</p>}
    </main>
  );
}
