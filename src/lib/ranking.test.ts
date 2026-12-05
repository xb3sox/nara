/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import type { ProductCard } from "@/lib/catalogue";
import type { Order, Signal, SignalKind } from "@/lib/store";
import { rankByAffinity, type RankInputs } from "@/lib/ranking";

// The post-purchase feedback contract (issue #37): a kept, product-linked order
// emits a purchase signal whose payload is the order id — the strongest
// positive nara knows (+4, above saved +3), with the purchased product's brand
// joining positiveBrands (+1 for siblings). A purchase signal joins the ORDER
// records to name the product; orphans boost nothing. Dislike still wins.
// Pure function: no clock reads, no store imports.

function product(slug: string, brandEn: string): ProductCard {
  return {
    slug,
    brand: { nameEn: brandEn, nameAr: brandEn },
    category: "dresses",
    nameEn: slug,
    nameAr: slug,
    imageUrl: `/products/${slug}.png`,
    isDemo: true,
    bestPrice: 100,
    bestShipping: "Free",
    currency: "SAR",
    offerCount: 1,
    inStockCount: 1,
  };
}

function order(o: Partial<Order> & { id: string }): Order {
  return {
    retailerSlug: "namshi",
    retailerNameEn: "Namshi",
    retailerNameAr: "نمشي",
    productSlug: "",
    productNameEn: "",
    productNameAr: "",
    source: "manual",
    orderNumber: "",
    date: "2025-12-01",
    total: 250,
    note: "",
    trackingUrl: "",
    returnBy: "",
    // A live purchase signal implies the answer was "kept" — the store never
    // leaves one behind otherwise (and ranking re-checks it as defense-in-depth).
    outcome: "kept",
    fit: null,
    outcomeNote: "",
    outcomeAt: null,
    createdAt: "2025-12-01T10:00:00.000Z",
    ...o,
  };
}

let seq = 0; // deterministic signal ids — tests never depend on crypto
function signal(kind: SignalKind, o: Partial<Signal> = {}): Signal {
  return {
    id: `sig-${++seq}`,
    productId: "",
    kind,
    payload: "",
    createdAt: "2025-12-05T10:00:00.000Z",
    ...o,
  };
}

/** rankByAffinity with the featured + learning-on defaults; per-test overrides. */
function rank(
  products: ProductCard[],
  opts: Partial<Pick<RankInputs, "saved" | "signals" | "orders" | "learning" | "sort">> = {}
): ProductCard[] {
  return rankByAffinity({ products, saved: [], signals: [], orders: [], learning: true, sort: "featured", ...opts });
}

describe("rankByAffinity — purchase boost (issue #37)", () => {
  it("a kept, linked purchase (+4) outranks a saved-only product (+3)", () => {
    const out = rank([product("saved-dress", "A"), product("bought-abaya", "B"), product("neutral-skirt", "C")], {
      saved: ["saved-dress"],
      signals: [signal("purchase", { productId: "bought-abaya", payload: "o1" })],
      orders: [order({ id: "o1", productSlug: "bought-abaya" })],
    });
    expect(out.map((p) => p.slug)).toEqual(["bought-abaya", "saved-dress", "neutral-skirt"]);
  });

  it("saved and purchased stack — a saved-and-bought product outranks a purchased-only one", () => {
    const out = rank([product("both", "A"), product("bought", "B")], {
      saved: ["both"],
      signals: [signal("purchase", { productId: "both", payload: "o1" })],
      orders: [order({ id: "o1", productSlug: "both" })],
    });
    expect(out.map((p) => p.slug)).toEqual(["both", "bought"]);
  });

  it("purchase (+4) beats like (+2)", () => {
    const out = rank([product("liked", "A"), product("bought", "B")], {
      signals: [signal("like", { productId: "liked" }), signal("purchase", { productId: "bought", payload: "o1" })],
      orders: [order({ id: "o1", productSlug: "bought" })],
    });
    expect(out.map((p) => p.slug)).toEqual(["bought", "liked"]);
  });

  it("the purchased product's brand joins positive brands — siblings inherit +1", () => {
    const out = rank([product("neutral-belt", "Other"), product("sibling-bag", "SADA Studio"), product("bought-bag", "SADA Studio")], {
      signals: [signal("purchase", { productId: "bought-bag", payload: "o1" })],
      orders: [order({ id: "o1", productSlug: "bought-bag" })],
    });
    // bought-bag 4+1 · sibling-bag +1 (brand inherited) · neutral 0
    expect(out.map((p) => p.slug)).toEqual(["bought-bag", "sibling-bag", "neutral-belt"]);
  });

  it("dislike beats purchase — a kept item later rejected still ranks last", () => {
    const out = rank([product("bought", "A"), product("neutral", "B")], {
      signals: [signal("dislike", { productId: "bought" }), signal("purchase", { productId: "bought", payload: "o1" })],
      orders: [order({ id: "o1", productSlug: "bought" })],
    });
    expect(out.map((p) => p.slug)).toEqual(["neutral", "bought"]);
  });

  it("learning off → byte-identical pass-through (same array reference)", () => {
    const products = [product("a", "A"), product("b", "B")];
    const out = rank(products, {
      learning: false,
      saved: ["a"],
      signals: [signal("purchase", { productId: "b", payload: "o1" })],
      orders: [order({ id: "o1", productSlug: "b" })],
    });
    expect(out).toBe(products);
  });

  it("explicit price sort stays exactly the server order (same array reference)", () => {
    const products = [product("a", "A"), product("b", "B")];
    const out = rank(products, {
      sort: "price-asc",
      saved: ["a"],
      signals: [signal("purchase", { productId: "b", payload: "o1" })],
      orders: [order({ id: "o1", productSlug: "b" })],
    });
    expect(out).toBe(products);
  });

  it("no signals and no orders → untouched (same array reference)", () => {
    const products = [product("a", "A"), product("b", "B")];
    expect(rank(products)).toBe(products);
  });

  it("ties keep the server's featured order", () => {
    const out = rank(
      [product("x1", "X"), product("x2", "X"), product("x-saved", "X"), product("n1", "N"), product("n2", "N")],
      { saved: ["x-saved"] }
    );
    // x-saved 3+1 · x1/x2 +1 tie (server order kept) · n1/n2 0 tie (server order kept)
    expect(out.map((p) => p.slug)).toEqual(["x-saved", "x1", "x2", "n1", "n2"]);
  });

  it("a purchase signal whose order is gone is ignored — server order kept", () => {
    // The signal's productId names a product, but the ORDER was deleted: the
    // join is the only source of truth, so nothing boosts.
    const out = rank([product("a", "A"), product("b", "B")], {
      signals: [signal("purchase", { productId: "b", payload: "deleted-order" })],
      orders: [],
    });
    expect(out.map((p) => p.slug)).toEqual(["a", "b"]);
  });

  it("the order record — not the signal's productId — names the purchased product", () => {
    const out = rank([product("a", "A"), product("b", "B")], {
      signals: [signal("purchase", { productId: "a", payload: "o1" })], // stale/mismatched productId
      orders: [order({ id: "o1", productSlug: "b" })], // the record says b was purchased
    });
    expect(out.map((p) => p.slug)).toEqual(["b", "a"]);
  });

  it("a purchase signal for an unlinked order boosts nothing", () => {
    const out = rank([product("a", "A")], {
      signals: [signal("purchase", { productId: "", payload: "o1" })],
      orders: [order({ id: "o1", productSlug: "" })], // unlinked — no product to boost
    });
    expect(out.map((p) => p.slug)).toEqual(["a"]);
  });

  it("a tampered/stale signal on a RETURNED order boosts nothing (outcome re-checked)", () => {
    // Defense-in-depth (PR #42 review N3): the store purges the signal when
    // the answer flips to returned, but if persisted state is tampered into a
    // returned order + surviving signal, ranking must not boost it.
    const out = rank([product("a", "A"), product("b", "B")], {
      signals: [signal("purchase", { productId: "a", payload: "o1" })],
      orders: [order({ id: "o1", productSlug: "a", outcome: "returned" })],
    });
    expect(out.map((p) => p.slug)).toEqual(["a", "b"]); // server order, no boost
  });
});
