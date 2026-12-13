import { redirect } from "next/navigation";

export default async function GalleryRedirect({ searchParams }) {
  const params = await searchParams;
  const preserved = new URLSearchParams();
  for (const key of ["search", "category", "sort", "page", "status", "minPrice", "maxPrice"]) {
    const value = params?.[key];
    if (typeof value === "string" && value.length <= 100) preserved.set(key, value);
  }
  redirect(`/${preserved.size ? `?${preserved}` : ""}#explore`);
}
