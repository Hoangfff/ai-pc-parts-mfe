import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: "/shopping",
  transpilePackages: ["@repo/core-shared", "@repo/ui", "@repo/ai-service-facade"],
};

export default nextConfig;
