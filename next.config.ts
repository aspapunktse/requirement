import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: {
    "/help": ["docs/help/*/*.md"],
    "/help/\\[...path\\]": ["docs/help/*/*.md"],
    "/help/diagrams/\\[id\\]": ["docs/help-diagrams/*.json", "docs/help-diagrams/sketchy-viewer.html"],
  },
  // The design proposals landing page is a static file; serve it at /design as well.
  rewrites() {
    return [{ source: "/design", destination: "/design/index.html" }];
  },
};

export default nextConfig;
