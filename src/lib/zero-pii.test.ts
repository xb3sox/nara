/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Zero-PII transport guard (#46).
 *
 * nara's privacy claim is architectural: user data (saved products, requests,
 * orders, signals, handoffs) lives ONLY in localStorage, and the ONLY network
 * calls the app makes are catalogue GETs. This test scans the shipped source
 * and fails if anyone reintroduces an outbound channel — a fetch with a
 * method other than GET (fetch defaults to GET, so any `method:` option is a
 * red flag), a beacon, an XHR, or a geolocation read. Test files are excluded
 * so the policy's own vocabulary can't trip it.
 */

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(p) && !/\.test\.(ts|tsx)$/.test(p)) out.push(p);
  }
  return out;
}

const srcFiles = walk(join(import.meta.dir, ".."));

describe("zero-PII transport policy (src/**, excluding tests)", () => {
  it("makes no non-GET fetch calls (no method: option on any fetch)", () => {
    const offenders: string[] = [];
    for (const f of srcFiles) {
      const src = readFileSync(f, "utf8");
      if (/fetch\([^)]*method\s*:/.test(src)) offenders.push(f);
    }
    expect(offenders).toEqual([]);
  });

  it("uses no sendBeacon, XHR, or WebSocket channels", () => {
    const offenders: string[] = [];
    for (const f of srcFiles) {
      const src = readFileSync(f, "utf8");
      if (/sendBeacon|XMLHttpRequest|new WebSocket/.test(src)) offenders.push(f);
    }
    expect(offenders).toEqual([]);
  });

  it("reads no device sensors (geolocation)", () => {
    const offenders: string[] = [];
    for (const f of srcFiles) {
      const src = readFileSync(f, "utf8");
      if (/navigator\.geolocation/.test(src)) offenders.push(f);
    }
    expect(offenders).toEqual([]);
  });

  it("scans a non-empty source tree (guard against a silently-empty walk)", () => {
    expect(srcFiles.length).toBeGreaterThan(20);
  });
});
