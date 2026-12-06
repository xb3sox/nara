/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { NextRequest } from "next/server";
import { CSP_HEADER, NONCE_HEADER, buildCsp } from "@/lib/csp";
import { middleware } from "@/middleware";

// #57 — the CSP contract, pinned. No `unsafe-inline` for scripts; dev-only
// `unsafe-eval`; zero-PII `connect-src 'self'`; frame/object/base/form
// locked down; nonce rotates per request and is forwarded to Next.

const nonce = "dGVzdC1ub25jZQ==";

describe("buildCsp", () => {
  it("production policy: nonce + strict-dynamic, no unsafe-eval for scripts", () => {
    const csp = buildCsp({ nonce, isDev: false });
    expect(csp).toContain(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`);
    expect(csp).not.toContain("unsafe-eval");
  });

  it("dev policy adds unsafe-eval for HMR — dev-only relaxation", () => {
    const csp = buildCsp({ nonce, isDev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain(`script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-eval'`);
  });

  it("locks down every required directive", () => {
    const csp = buildCsp({ nonce, isDev: false });
    for (const directive of [
      "default-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self'",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ]) {
      expect(csp).toContain(directive);
    }
  });

  it("style-src is the ONLY directive allowing unsafe-inline (React inline style attrs)", () => {
    const csp = buildCsp({ nonce, isDev: false });
    const clauses = csp.split("; ").filter((c) => c.includes("unsafe-inline"));
    expect(clauses).toEqual(["style-src 'self' 'unsafe-inline'"]);
  });
});

describe("middleware", () => {
  const run = () => middleware(new NextRequest("http://localhost:3000/"));

  it("sets the CSP header on the response with a nonce", () => {
    const res = run();
    const csp = res.headers.get(CSP_HEADER);
    expect(csp).toBeTruthy();
    expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  });

  it("rotates the nonce per request (never reused)", () => {
    const a = run().headers.get(CSP_HEADER) ?? "";
    const b = run().headers.get(CSP_HEADER) ?? "";
    const nonceOf = (csp: string) => csp.match(/'nonce-([^']+)'/)?.[1];
    expect(nonceOf(a)).toBeTruthy();
    expect(nonceOf(b)).toBeTruthy();
    expect(nonceOf(a)).not.toBe(nonceOf(b));
  });

  it("forwards the nonce + CSP to the app via request headers (Next pattern)", () => {
    const res = run();
    const csp = res.headers.get(CSP_HEADER) ?? "";
    const nonce = csp.match(/'nonce-([^']+)'/)?.[1] ?? "";
    // NextResponse.next({request:{headers}}) echoes forwarded headers back on
    // the response's `x-middleware-request-*` set — the mechanism the app
    // (and Next's script nonce plumbing) consumes.
    const forwardedCsp = res.headers.get(`x-middleware-request-${CSP_HEADER.toLowerCase()}`);
    const forwardedNonce = res.headers.get(`x-middleware-request-${NONCE_HEADER}`);
    expect(forwardedCsp).toBe(csp);
    expect(forwardedNonce).toBe(nonce);
  });

  it("test/production environment policy contains no unsafe-eval", () => {
    // NODE_ENV in `bun test` is "test" — closer to prod than dev; the dev
    // relaxation must be gated on "development" exactly.
    const csp = run().headers.get(CSP_HEADER) ?? "";
    expect(csp).not.toContain("unsafe-eval");
  });
});
