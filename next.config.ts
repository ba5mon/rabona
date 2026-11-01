import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev server only: allow testing from a phone on the local network or through a temporary tunnel.
  allowedDevOrigins: ["192.168.*.*", "*.trycloudflare.com"],
};

export default nextConfig;
