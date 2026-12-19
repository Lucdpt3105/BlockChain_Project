// Shared by the server render and client retries, keeping filters identical.
export function marketplaceRequest(query) {
  const params = new URLSearchParams(query);
  const tab = params.get("tab") || "all";
  if (tab === "collections") return `/collections?${new URLSearchParams({ page: String(Math.max(1, Number(params.get("page")) || 1)), limit: "12", search: params.get("search") || "", nftOnly: "1" })}`;
  params.delete("tab"); params.delete("view");
  params.set("nftOnly", "1");
  if (tab === "listed") params.set("status", "listed");
  if (tab === "new") { params.set("newOnly", "1"); params.set("sort", "newest"); }
  return `/artworks/marketplace?${params}`;
}
