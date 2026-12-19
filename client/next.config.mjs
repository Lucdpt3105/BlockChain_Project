const backendOrigin = process.env.BACKEND_API_URL || `http://127.0.0.1:${process.env.LOCAL_API_PORT || "4002"}`;
const publicApiOrigin = process.env.NEXT_PUBLIC_API_URL ? new URL(process.env.NEXT_PUBLIC_API_URL) : null;
const ipfsOrigin = new URL(process.env.NEXT_PUBLIC_IPFS_GATEWAY || "https://gateway.pinata.cloud/ipfs/");

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: { root: process.cwd() },
  images: {
    minimumCacheTTL: 86400,
    remotePatterns: [{ protocol: "https", hostname: "ipfs.io" }, { protocol: ipfsOrigin.protocol.slice(0, -1), hostname: ipfsOrigin.hostname, port: ipfsOrigin.port, pathname: `${ipfsOrigin.pathname.replace(/\/+$/, "")}/**` }, ...(publicApiOrigin ? [{ protocol: publicApiOrigin.protocol.slice(0, -1), hostname: publicApiOrigin.hostname, port: publicApiOrigin.port }] : [])],
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backendOrigin}/api/:path*` },
      { source: "/uploads/:path*", destination: `${backendOrigin}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
