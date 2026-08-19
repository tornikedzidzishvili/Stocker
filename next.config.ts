import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["node:sqlite"],
  experimental: { optimizePackageImports: ["lucide-react", "recharts"] },
};

export default nextConfig;
