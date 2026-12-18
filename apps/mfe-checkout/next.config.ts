import type { NextConfig } from "next";

const HOST_URL = process.env.HOST_URL ?? "http://localhost:3000";

const nextConfig: NextConfig = {
  basePath: "/checkout",
  transpilePackages: ["@repo/core-shared", "@repo/ui", "@repo/ai-service-facade"],
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${HOST_URL}/api/:path*`,
        basePath: false,
      },
    ];
  },
};

export default nextConfig;
