/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import pkg from "../../package.json";

// #47 — supply-side weight budget. The sandbox slice's CI gate is lint +
// types + unit tests (no production bundle step), so client weight can't be
// measured post-build. What CAN be pinned deterministically is what goes in:
//
//   1. a hard cap on runtime dependency count, and
//   2. a forbid-list of known-heavy libraries that have no business in a
//      mobile-first guest app with a first-load JS budget (docs/PERFORMANCE.md).
//
// Both are pure package.json checks — zero flake. Bumping the cap is allowed,
// but it's a review-visible diff against docs/PERFORMANCE.md, which is exactly
// where the budget conversation belongs.

// Measured 2025-12-06: 56 runtime deps (the shadcn/ui Radix set dominates —
// scaffolded, not all tree-shaken into pages). Headroom of 4 forces additions
// to be a decision, not an accident.
const RUNTIME_DEP_CAP = 60;
const DEV_DEP_CAP = 15;

// Unambiguous client-weight offenders (duplicate-purpose or multi-hundred-KB):
// date-fns already covers dates, zod covers validation, recharts covers charts,
// lucide covers icons. None of these may ever enter the runtime dependency set.
const FORBIDDEN_RUNTIME_DEPS = [
  "moment",
  "moment-timezone",
  "lodash",
  "lodash-es",
  "underscore",
  "jquery",
  "rxjs",
  "core-js",
  "@mui/material",
  "antd",
  "d3",
  "chart.js",
  "three",
] as const;

const deps = Object.keys(pkg.dependencies ?? {}).sort();
const devDeps = Object.keys(pkg.devDependencies ?? {}).sort();

describe("dependency budget — runtime", () => {
  it(`declares ≤ ${RUNTIME_DEP_CAP} runtime dependencies (currently ${deps.length})`, () => {
    expect(deps.length).toBeLessThanOrEqual(RUNTIME_DEP_CAP);
  });

  it("declares no known-heavy offenders", () => {
    const offenders = deps.filter((d) =>
      (FORBIDDEN_RUNTIME_DEPS as readonly string[]).includes(d)
    );
    expect(offenders).toEqual([]); // if this fails: reach for the existing stack instead
  });
});

describe("dependency budget — dev", () => {
  it(`declares ≤ ${DEV_DEP_CAP} dev dependencies (currently ${devDeps.length})`, () => {
    expect(devDeps.length).toBeLessThanOrEqual(DEV_DEP_CAP);
  });

  it("keeps heavy offenders out of devDependencies too (no lazy side-doors)", () => {
    const offenders = devDeps.filter((d) =>
      (FORBIDDEN_RUNTIME_DEPS as readonly string[]).includes(d)
    );
    expect(offenders).toEqual([]);
  });
});
