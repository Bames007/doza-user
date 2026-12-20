// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "firebase-admin",
    "@firebase/database",
    "@firebase/app",
    "@firebase/auth",
    "@firebase/util",
    "@mediapipe/tasks-vision",
  ],
  transpilePackages: ["pdfjs-dist"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "mdidurrpuasvpanobgud.supabase.co" },
      { protocol: "https", hostname: "plus.unsplash.com" },
      { protocol: "https", hostname: "source.unsplash.com" },
      { protocol: "https", hostname: "randomuser.me" },
    ],
  },
  turbopack: {},
};

export default nextConfig;
