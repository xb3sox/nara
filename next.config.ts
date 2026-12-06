import type { NextConfig } from "next";

// Baseline security headers (#46). Deliberately NOT a CSP yet: Next.js needs
// nonce/hash plumbing for its inline bootstrap scripts, and a broken CSP is
// worse than none — filed as a follow-up instead of shipping a lax one that
// only looks like protection.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Zero-PII posture: never leak the in-app URL (or query params) as a referrer.
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
  // nara uses no powerful APIs — deny all of them by default.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
