import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: false,
  output: "standalone",
  eslint: {
    // pre-existing lint errors across the codebase shouldn't block production builds;
    // `npm run lint` still runs them separately.
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;