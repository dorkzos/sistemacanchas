import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "rdyizkjdliuzktftozaw.supabase.co",
        pathname: "/storage/v1/object/public/canchas/**",
      },
    ],
  },
};

export default nextConfig;
