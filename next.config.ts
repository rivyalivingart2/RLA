import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // The public site and Studio have separate outer layouts, so the 404 page
    // for addresses outside both is src/app/global-not-found.tsx.
    globalNotFound: true,
    // The order form sends up to three reference photos. They are made smaller in the
    // browser first; hosts themselves refuse requests much above 4 MB.
    serverActions: { bodySizeLimit: "10mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
