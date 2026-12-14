import MyArtworkList from "../../../src/components/MyArtworkList";

export const metadata = { title: "NFT của tôi" };
export default function CollectionPage() {
  return <main className="content-width editorial-page"><p className="section-index">KRYPT / NFT CỦA TÔI</p><h1>Tác phẩm của bạn</h1><MyArtworkList /></main>;
}
