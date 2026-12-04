import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: "/profile",
  transpilePackages: ["@repo/core-shared", "@repo/ui"],
};

export default nextConfig;
