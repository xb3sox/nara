/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { HANDOFF_CAP, HANDOFF_TTL_DAYS, recordHandoff, type Handoff } from "@/lib/store";

// The handoff-log contract (issue #35): a "Go to store" click is a fact, not a
// purchase claim — newest-first, deduped by product+retailer identity (a repeat
// click refreshes the fact), pruned past the 7-day TTL on every write, and
// hard-capped. These tests pin the transition edges; the store action is a thin
// wrapper around this pure function with a single clock read.

const NOW = new Date("2025-06-10T12:00:00.000Z");
const DAY = 86_400_000;

/** A click fact (the recordHandoff input shape — id/at are the store's job). */
function fact(h: Partial<Omit<Handoff, "id" | "at">> & { productSlug: string; retailerSlug: string }) {
  return {
    productNameEn: "Base Leather Sneaker",
    productNameAr: "حذاء بيس الجلدي",
    retailerNameEn: "Centrepoint",
    retailerNameAr: "سنتربوينت",
    url: "https://example.com/offer",
    ...h,
  };
}

/** A logged handoff entry. */
function entry(h: Partial<Handoff> & { productSlug: string; retailerSlug: string }): Handoff {
  return { id: crypto.randomUUID(), at: NOW.toISOString(), ...fact(h) };
}

describe("recordHandoff", () => {
  it("empty log → single newest-first entry stamped with the caller's clock (single clock read)", () => {
    const out = recordHandoff([], fact({ productSlug: "sneaker", retailerSlug: "centrepoint" }), NOW);
    expect(out).toHaveLength(1);
    expect(out[0].productSlug).toBe("sneaker");
    expect(out[0].retailerSlug).toBe("centrepoint");
    expect(out[0].at).toBe(NOW.toISOString());
    expect(out[0].id).toBeTruthy();
  });

  it("repeat click on the same product+retailer moves to front and refreshes at/url/name snapshots — no duplicate", () => {
    const stale = entry({
      productSlug: "sneaker",
      retailerSlug: "centrepoint",
      url: "https://old.example.com",
      productNameEn: "Old name",
      at: new Date(NOW.getTime() - DAY).toISOString(),
    });
    const other = entry({ productSlug: "abaya", retailerSlug: "namshi" });
    const out = recordHandoff(
      [other, stale],
      fact({ productSlug: "sneaker", retailerSlug: "centrepoint", url: "https://new.example.com" }),
      NOW
    );
    expect(out).toHaveLength(2);
    expect(out[0].productSlug).toBe("sneaker"); // moved to front
    expect(out[0].url).toBe("https://new.example.com"); // url refreshed
    expect(out[0].productNameEn).toBe("Base Leather Sneaker"); // name snapshot refreshed
    expect(out[0].at).toBe(NOW.toISOString()); // at refreshed
    expect(out[0].id).not.toBe(stale.id); // a repeat click is a new fact
    expect(out.filter((x) => x.productSlug === "sneaker")).toHaveLength(1); // never duplicated
    expect(out[1].productSlug).toBe("abaya"); // untouched entry keeps its position behind
  });

  it("identity is product+retailer — same product at another retailer (and vice versa) stays a separate fact", () => {
    const base = entry({ productSlug: "sneaker", retailerSlug: "centrepoint" });
    const outA = recordHandoff([base], fact({ productSlug: "sneaker", retailerSlug: "namshi" }), NOW);
    expect(outA).toHaveLength(2);
    const outB = recordHandoff([base], fact({ productSlug: "abaya", retailerSlug: "centrepoint" }), NOW);
    expect(outB).toHaveLength(2);
  });

  it("prunes facts older than the TTL on write; a fact exactly TTL-old survives", () => {
    const stale = entry({
      productSlug: "gone",
      retailerSlug: "r",
      at: new Date(NOW.getTime() - (HANDOFF_TTL_DAYS * DAY + 1)).toISOString(),
    });
    const edge = entry({
      productSlug: "edge",
      retailerSlug: "r",
      at: new Date(NOW.getTime() - HANDOFF_TTL_DAYS * DAY).toISOString(), // exactly 7 days old — not older
    });
    const out = recordHandoff([stale, edge], fact({ productSlug: "fresh", retailerSlug: "other" }), NOW);
    expect(out.map((x) => x.productSlug)).toEqual(["fresh", "edge"]);
  });

  it("an unreadable timestamp can't be vouched for — pruned on write", () => {
    const corrupt = entry({ productSlug: "corrupt", retailerSlug: "r", at: "not-a-date" });
    const out = recordHandoff([corrupt], fact({ productSlug: "fresh", retailerSlug: "r" }), NOW);
    expect(out.map((x) => x.productSlug)).toEqual(["fresh"]);
  });

  it("cap: never exceeds HANDOFF_CAP — the oldest (tail) is evicted on write", () => {
    // p0..p9, newest-first (p0 newest) — the invariant the store maintains.
    const full: Handoff[] = Array.from({ length: HANDOFF_CAP }, (_, i) =>
      entry({ productSlug: `p${i}`, retailerSlug: "r", at: new Date(NOW.getTime() - i * 60_000).toISOString() })
    );
    const out = recordHandoff(full, fact({ productSlug: "fresh", retailerSlug: "r" }), NOW);
    expect(out).toHaveLength(HANDOFF_CAP);
    expect(out[0].productSlug).toBe("fresh");
    expect(out.map((x) => x.productSlug)).not.toContain("p9"); // oldest evicted
    expect(out).toHaveLength(new Set(out.map((x) => x.id)).size); // all distinct facts
  });

  it("cap after dedup: refreshing an existing fact inside a full log never evicts a live one", () => {
    const full: Handoff[] = Array.from({ length: HANDOFF_CAP }, (_, i) =>
      entry({ productSlug: `p${i}`, retailerSlug: "r", at: new Date(NOW.getTime() - i * 60_000).toISOString() })
    );
    // Refresh p5 (a mid-log fact): it dedups away, so the log has 9 + the refresh = 10 — p9 survives.
    const out = recordHandoff(full, fact({ productSlug: "p5", retailerSlug: "r" }), NOW);
    expect(out).toHaveLength(HANDOFF_CAP);
    expect(out.map((x) => x.productSlug)).toContain("p9");
    expect(out.filter((x) => x.productSlug === "p5")).toHaveLength(1);
    expect(out[0].productSlug).toBe("p5");
  });
});
