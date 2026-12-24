import type { NextConfig } from "next";

const SHOPPING_URL = process.env.SHOPPING_URL ?? "http://localhost:3001";
const CHECKOUT_URL = process.env.CHECKOUT_URL ?? "http://localhost:3002";
const PROFILE_URL = process.env.PROFILE_URL ?? "http://localhost:3003";
const BUILDER_URL = process.env.BUILDER_URL ?? "http://localhost:3004";

const nextConfig: NextConfig = {
  transpilePackages: ["@repo/core-shared", "@repo/ui", "@repo/ai-service-facade"],
  async rewrites() {
    return [
      {
        source: "/shopping",
        destination: `${SHOPPING_URL}/shopping`,
      },
      {
        source: "/shopping/:path*",
        destination: `${SHOPPING_URL}/shopping/:path*`,
      },
      {
        source: "/checkout",
        destination: `${CHECKOUT_URL}/checkout`,
      },
      {
        source: "/checkout/:path*",
        destination: `${CHECKOUT_URL}/checkout/:path*`,
      },
      {
        source: "/profile",
        destination: `${PROFILE_URL}/profile`,
      },
      {
        source: "/profile/:path*",
        destination: `${PROFILE_URL}/profile/:path*`,
      },
      {
        source: "/builder",
        destination: `${BUILDER_URL}/builder`,
      },
      {
        source: "/builder/:path*",
        destination: `${BUILDER_URL}/builder/:path*`,
      },
    ];
  },
};

export default nextConfig;
