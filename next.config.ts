import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: false,

  turbopack: {
    root: process.cwd(),
  },

  reactStrictMode: true,

  poweredByHeader: false,
};

export default nextConfig;