import { absoluteUrl, siteUrl } from "./lib/seo";

export default function robots() {
  if (!siteUrl) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard/", "/profile/", "/create", "/login", "/register", "/forgot-password", "/reset-password", "/verify-email"] }, sitemap: absoluteUrl("/sitemap.xml") };
}
