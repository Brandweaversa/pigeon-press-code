import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: false,
  allowedDevOrigins: ["preview-chat-c96003d9-9a17-4405-accf-e03e1b4c7c01.space-z.ai"],
  async headers() {
    return [
      {
        // The service worker script must never be cached long, or SW updates
        // stop reaching devices; Service-Worker-Allowed lets it control /.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
