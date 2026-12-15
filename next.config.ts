import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  logging: false,
  experimental: {
    turbopackFileSystemCacheForDev: false,
  },
};

export default nextConfig;
