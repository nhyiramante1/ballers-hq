import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @campus-ball/shared and /db ship raw TypeScript rather than a build step, so Next
  // has to compile them itself.
  transpilePackages: ["@campus-ball/shared", "@campus-ball/db"],
};

export default nextConfig;
