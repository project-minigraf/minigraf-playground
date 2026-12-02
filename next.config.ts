import type { NextConfig } from "next";
import lockfile from "./package-lock.json";

const nextConfig: NextConfig = {
  turbopack: {},
  env: { NEXT_PUBLIC_MINIGRAF_DOCS_VERSION: lockfile.packages["node_modules/@minigraf/browser"].version },
  transpilePackages: ['@minigraf/browser'],
};

export default nextConfig;
