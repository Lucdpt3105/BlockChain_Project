import { notFound } from "next/navigation";
import AdminManager from "@/components/admin/AdminManager";

export default async function AdminSectionPage({ params }) {
  const { section } = await params;
  if (!["artworks", "categories", "collections", "users"].includes(section)) notFound();
  return <AdminManager key={section} kind={section} />;
}
