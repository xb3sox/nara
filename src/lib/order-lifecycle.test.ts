/// <reference types="bun-types" /> // "bun:test" types for `bun test` (Bun's built-in runner — zero new deps)
import { describe, expect, it } from "bun:test";
import { daysLeft, returnState } from "@/lib/order-lifecycle";

// The return-lifecycle contract (issue #36): every value is user-entered, every
// state is derived at render. These tests pin the boundary edges — the last
// day, the day before, the day after (closed, negative days), no deadline at
// all (none), and month/year rollover. Pure functions: `today` is always a
// parameter, never a clock read.

describe("returnState", () => {
  it("no returnBy → none — a missing deadline is never fabricated into a state", () => {
    expect(returnState({ returnBy: "" }, "2025-12-28")).toBe("none");
  });

  it("returnBy === today → lastday (the last day to act, still open)", () => {
    expect(returnState({ returnBy: "2025-12-28" }, "2025-12-28")).toBe("lastday");
  });

  it("returnBy one day ahead → open", () => {
    expect(returnState({ returnBy: "2025-12-29" }, "2025-12-28")).toBe("open");
  });

  it("returnBy before today → closed", () => {
    expect(returnState({ returnBy: "2025-12-27" }, "2025-12-28")).toBe("closed");
  });

  it("month/year rollover: returnBy 2026-01-03 vs today 2025-12-28 → open", () => {
    expect(returnState({ returnBy: "2026-01-03" }, "2025-12-28")).toBe("open");
  });

  it("garbage returnBy (tampered storage) → none — never fabricated into a state", () => {
    // Regex-valid shape but not a real calendar date — parses to NaN.
    expect(returnState({ returnBy: "2025-13-45" }, "2025-12-28")).toBe("none");
    // Not even ISO shape.
    expect(returnState({ returnBy: "soon" }, "2025-12-28")).toBe("none");
  });
});

describe("daysLeft", () => {
  it("no returnBy → null — days-left of nothing is nothing", () => {
    expect(daysLeft({ returnBy: "" }, "2025-12-28")).toBeNull();
  });

  it("last day → 0 days left", () => {
    expect(daysLeft({ returnBy: "2025-12-28" }, "2025-12-28")).toBe(0);
  });

  it("one day left", () => {
    expect(daysLeft({ returnBy: "2025-12-29" }, "2025-12-28")).toBe(1);
  });

  it("three days left (the summary-strip ≤3 threshold)", () => {
    expect(daysLeft({ returnBy: "2025-12-31" }, "2025-12-28")).toBe(3);
  });

  it("past deadline → closed with NEGATIVE days (rendered honestly, never clamped)", () => {
    expect(daysLeft({ returnBy: "2025-12-27" }, "2025-12-28")).toBe(-1);
    expect(daysLeft({ returnBy: "2025-12-01" }, "2025-12-28")).toBe(-27);
  });

  it("month/year rollover: 2026-01-03 vs today 2025-12-28 → 6 days left", () => {
    expect(daysLeft({ returnBy: "2026-01-03" }, "2025-12-28")).toBe(6);
  });

  it("garbage returnBy (tampered storage) → null — never a NaN chip", () => {
    expect(daysLeft({ returnBy: "2025-13-45" }, "2025-12-28")).toBeNull();
    expect(daysLeft({ returnBy: "soon" }, "2025-12-28")).toBeNull();
  });
});
