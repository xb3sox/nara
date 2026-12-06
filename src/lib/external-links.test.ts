/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { safeExternalUrl } from "@/lib/safe-url";

/**
 * External-link policy tests (#46).
 *
 * Every anchor that opens a new browsing context (target="_blank") must carry
 * the full rel policy — "noopener noreferrer nofollow" — so retailer handoffs
 * can't be reverse-tabnabbed, leak the referrer, or pass link equity the demo
 * catalogue never earned. This is a source-scan test on purpose: the policy
 * is about what ships in the JSX, so a failing test names the exact file to
 * fix rather than hoping a runtime path was exercised.
 */

const naraDir = join(import.meta.dir, "../components/nara");
const REL_POLICY = 'rel="noopener noreferrer nofollow"';

function componentFiles(): string[] {
  return readdirSync(naraDir).filter((f) => f.endsWith(".tsx"));
}

describe("external-link policy (src/components/nara/*.tsx)", () => {
  it("every target=\"_blank\" is paired with the full rel policy", () => {
    const offenders: string[] = [];
    for (const file of componentFiles()) {
      const src = readFileSync(join(naraDir, file), "utf8");
      const blanks = (src.match(/target="_blank"/g) ?? []).length;
      const rels = (src.match(new RegExp(REL_POLICY.replace(/"/g, '\\"'), "g")) ?? []).length;
      if (blanks !== rels) offenders.push(`${file}: ${blanks} target=_blank vs ${rels} rel policy`);
    }
    expect(offenders).toEqual([]);
  });

  it("no javascript:/data: href literals anywhere in components", () => {
    const offenders: string[] = [];
    for (const file of componentFiles()) {
      const src = readFileSync(join(naraDir, file), "utf8");
      if (/href=["'](javascript|data):/i.test(src)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});

describe("safeExternalUrl (render-time defense-in-depth)", () => {
  it("accepts plain http(s) URLs", () => {
    expect(safeExternalUrl("https://example.com/track/123")).toBe("https://example.com/track/123");
    expect(safeExternalUrl("http://example.com")).toBe("http://example.com");
  });

  it("trims before validating", () => {
    expect(safeExternalUrl("  https://example.com  ")).toBe("https://example.com");
  });

  it("rejects dangerous schemes", () => {
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("JAVASCRIPT:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,hi")).toBeNull();
    expect(safeExternalUrl("vbscript:x")).toBeNull();
  });

  it("rejects empty and schemeless values", () => {
    expect(safeExternalUrl("")).toBeNull();
    expect(safeExternalUrl("   ")).toBeNull();
    expect(safeExternalUrl("example.com/track")).toBeNull();
  });

  it("rejects overlong values (bound mirrors the form's 500-char cap)", () => {
    expect(safeExternalUrl(`https://example.com/${"a".repeat(500)}`)).toBeNull();
    expect(safeExternalUrl(`https://example.com/${"a".repeat(400)}`)).toBe(`https://example.com/${"a".repeat(400)}`);
  });
});
