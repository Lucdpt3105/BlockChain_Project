import MyArtworkList from "../../../src/components/MyArtworkList";

export const metadata = { title: "NFT của tôi" };
export default function CollectionPage() {
  return <main className="content-width studio-page"><MyArtworkList /></main>;
}
