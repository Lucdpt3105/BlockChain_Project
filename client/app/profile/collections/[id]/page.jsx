import ProfileHub from "../../../../src/components/ProfileHub";

export const metadata = { title: "Quản lý bộ sưu tập" };

export default async function ManageCollectionPage({ params }) {
  const { id } = await params;
  return <ProfileHub mode="collections" collectionId={id} />;
}
