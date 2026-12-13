const backendOrigin = process.env.BACKEND_API_URL || `http://127.0.0.1:${process.env.LOCAL_API_PORT || "4002"}`;
const publicApiOrigin = process.env.NEXT_PUBLIC_API_URL ? new URL(process.env.NEXT_PUBLIC_API_URL) : null;

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: { root: process.cwd() },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "ipfs.io" }, ...(publicApiOrigin ? [{ protocol: publicApiOrigin.protocol.slice(0, -1), hostname: publicApiOrigin.hostname, port: publicApiOrigin.port }] : [])],
  },
  async redirects() {
    return [{ source: "/gallery", destination: "/#explore", permanent: true }];
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backendOrigin}/api/:path*` },
      { source: "/uploads/:path*", destination: `${backendOrigin}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
