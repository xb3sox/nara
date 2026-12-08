/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { beforeAll, describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { GET as getProducts } from "./products/route";
import { GET as getProductDetail } from "./products/[slug]/route";
import { GET as getRetailers } from "./retailers/route";

// #47 — deterministic response-size guards for the catalogue API.
//
// Why this exists: CI runs lint + types + unit tests (no production build in
// the sandbox slice), so "it feels fast" is not a gate. These tests invoke the
// real route handlers against the real (seeded) SQLite catalogue and pin:
//   1. response byte sizes under explicit caps (docs/PERFORMANCE.md budgets),
//   2. the demo catalogue shape (count = the committed seed) so the guard
//      can't be defeated by an accidentally-empty database,
//   3. the demo flag stays propagated (ADR-005).
//
// Determinism: the seed (scripts/seed.ts) is committed data — same bytes every
// run, CI and local. Caps are generous (≈4x baseline) by design: they catch
// accidental unbounded growth (serializer regressions, catalogue bloat,
// dropping field hygiene), not ±10% noise. Byte size is order-insensitive, so
// DB row order can never flake this.
//
// If a cap legitimately needs to move (catalogue grew on purpose), update
// docs/PERFORMANCE.md baselines + caps in the same PR — that's the budget
// conversation, held once, in review.

const REPO_ROOT = join(import.meta.dir, "..", "..", "..");
const DB_PATH = join(REPO_ROOT, "db", "custom.db");
const DEMO_PRODUCT_COUNT = 10; // scripts/seed.ts — pinned on purpose (see above)

// Response-size caps in bytes (baselines measured 2025-12-06, dev server,
// n=1 serialization — see docs/PERFORMANCE.md for the full budget table).
const CAPS = {
  match: 32_768, //  /api/products?include=offers — baseline 7,693 B
  browse: 16_384, // /api/products               — baseline 3,314 B
  retailers: 4_096, // /api/retailers            — baseline   253 B
  detail: 8_192, //  /api/products/[slug]        — baseline 1,115 B
} as const;

const enc = new TextEncoder();
const byteLength = (s: string) => enc.encode(s).length;
const req = (url: string) => new NextRequest(url);

// Self-provision: a fresh clone has no db/ (gitignored). CI seeds explicitly;
// locally this keeps the guard honest without manual setup. Same two commands
// as the documented regeneration procedure (docs/RUNBOOK.md).
beforeAll(() => {
  if (existsSync(DB_PATH)) return;
  console.warn("[size-guard] db/custom.db missing — provisioning (prisma db push + seed)…");
  const run = (cmd: string[]) =>
    Bun.spawnSync(cmd, { cwd: REPO_ROOT, stdout: "ignore", stderr: "pipe" });
  // #58 — Prisma 7 removed the --skip-generate flag from db push (and db push
  // no longer auto-generates anyway; the postinstall hook owns generation).
  const push = run(["bunx", "prisma", "db", "push"]);
  if (push.exitCode !== 0) {
    throw new Error(
      `[size-guard] prisma db push failed:\n${push.stderr.toString().slice(0, 500)}`
    );
  }
  const seed = run(["bun", "scripts/seed.ts"]);
  if (seed.exitCode !== 0) {
    throw new Error(
      `[size-guard] seed failed:\n${seed.stderr.toString().slice(0, 500)}`
    );
  }
});

describe("response-size guard — /api/products?include=offers (match payload)", () => {
  it("is under cap and carries the full demo catalogue", async () => {
    const res = await getProducts(req("http://localhost/api/products?include=offers"));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(byteLength(text)).toBeLessThan(CAPS.match);
    const body = JSON.parse(text);
    expect(body.count).toBe(DEMO_PRODUCT_COUNT);
    expect(body.demo).toBe(true); // ADR-005: demo data is always labelled
  });
});

describe("response-size guard — /api/products (browse)", () => {
  it("is under cap and lists the demo catalogue", async () => {
    const res = await getProducts(req("http://localhost/api/products"));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(byteLength(text)).toBeLessThan(CAPS.browse);
    const body = JSON.parse(text);
    expect(body.count).toBe(DEMO_PRODUCT_COUNT);
    expect(body.demo).toBe(true);
  });
});

describe("response-size guard — /api/retailers", () => {
  it("is under cap", async () => {
    const res = await getRetailers();
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(byteLength(text)).toBeLessThan(CAPS.retailers);
    const body = JSON.parse(text);
    expect(Array.isArray(body.retailers)).toBe(true);
    expect(body.retailers.length).toBeGreaterThan(0);
  });
});

describe("response-size guard — /api/products/[slug] (evaluation payload)", () => {
  it("is under cap with offers + similar", async () => {
    const slug = "noor-abaya"; // committed seed slug — deterministic
    const res = await getProductDetail(req(`http://localhost/api/products/${slug}`), {
      params: Promise.resolve({ slug }),
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(byteLength(text)).toBeLessThan(CAPS.detail);
    const body = JSON.parse(text);
    expect(body.product?.slug).toBe(slug);
    expect(Array.isArray(body.product?.offers)).toBe(true);
    expect(body.product?.offers.length).toBeGreaterThan(0);
  });
});
