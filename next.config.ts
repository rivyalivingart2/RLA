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
  // Studio is private: its pages may not be shown inside another site, kept in a shared cache, or sniffed for a type.
  async headers() {
    return [
      {
        source: "/studio/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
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
