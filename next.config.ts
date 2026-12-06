import type { NextConfig } from "next";

// Baseline security headers (#46). CSP is NOT here: it needs a per-request
// nonce, so it is set by src/middleware.ts (nonce pattern — #57), where the
// nonce is also forwarded to Next so bootstrap scripts are signed. The two
// mechanisms merge on every response.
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
