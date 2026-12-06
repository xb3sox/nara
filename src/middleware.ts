import { CSP_HEADER, NONCE_HEADER, buildCsp } from "@/lib/csp";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Nonce-based Content-Security-Policy middleware (#57).
 *
 * Per request: generate a fresh nonce → forward it to the app (Next reads
 * the CSP header from the request and applies the nonce to its bootstrap
 * scripts — documented pattern) → set the identical policy on the response.
 * The nonce is never reused and never cached: a shared nonce would leak
 * across sessions and defeat the point.
 */

export function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp({
    nonce,
    isDev: process.env.NODE_ENV === "development",
  });

  const requestHeaders = new Headers(request.headers);
  // Next.js reads the nonce out of the CSP header on the REQUEST.
  requestHeaders.set(CSP_HEADER, csp);
  requestHeaders.set(NONCE_HEADER, nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(CSP_HEADER, csp);
  return response;
}

export const config = {
  // Every path gets the policy — documents need it; API/asset responses
  // carrying it is harmless defense-in-depth (frame-ancestors etc.).
  matcher: "/:path*",
};
