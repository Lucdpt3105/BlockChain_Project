export function primaryNavSection(pathname, tab) {
  if (pathname === "/profile/collections" || pathname.startsWith("/profile/collections/")) return "collections";
  if (pathname.startsWith("/collections/")) return "collections";
  if (pathname === "/collections") return tab === "collections" ? "collections" : "explore";
  if (pathname.startsWith("/dashboard")) return "mine";
  if (pathname === "/gallery" || pathname.startsWith("/artists/")) return "gallery";
  return null;
}
