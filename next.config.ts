import type { NextConfig } from "next";

// `npm run build:pages` sets NEXT_PUBLIC_SENTINEL_EDITION=static (see lib/edition.ts).
const staticEdition = process.env.NEXT_PUBLIC_SENTINEL_EDITION === "static";
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");

const nextConfig: NextConfig = staticEdition
  ? {
      // Browser-only web preview: plain files in out/, no server.
      output: "export",
      distDir: "out",
      basePath: basePath || undefined,
      trailingSlash: true,
      // Only *.static.tsx route files: the account, admin and API routes need a server.
      pageExtensions: ["static.tsx"],
      images: { unoptimized: true },
      poweredByHeader: false,
      devIndicators: false,
    }
  : {
      poweredByHeader: false,
      devIndicators: false,
    };

export default nextConfig;
