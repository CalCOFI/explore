import { describe, it, expect } from "vitest";
import { scaleDomain, fmtSig, FULL_EXTENT } from "../src/scale";

describe("scaleDomain", () => {
  it("a count-like variable starts at 0 and tops at the 95th percentile of the nonzero places", () => {
    const vals = [...Array(900).fill(0), ...Array.from({ length: 100 }, (_, i) => (i + 1) / 100)];
    const { dom, clipped } = scaleDomain(vals, "mean", true);
    expect(dom[0]).toBe(0);
    expect(dom[1]).toBeCloseTo(0.96, 2); // the 95th percentile of 0.01…1.00, not of the whole list (which is 0)
    expect(clipped).toBe(true);
  });
  it("mostly zeros no longer collapse to 0 to 0", () => {
    const { dom } = scaleDomain([0, 0, 0, 0, 0, 0, 0, 0, 0, 0.03], "mean", true);
    expect(dom[1]).toBeGreaterThan(0);
  });
  it("all zeros give a window that is not empty", () => {
    const { dom } = scaleDomain([0, 0, 0], "mean", true);
    expect(dom[1]).toBeGreaterThan(dom[0]);
  });
  it("no rows give a window that is not empty", () => { const { dom } = scaleDomain([], "mean", true); expect(dom[1]).toBeGreaterThan(dom[0]); });
  it("ignores NaN, null and Infinity", () => {
    const { dom } = scaleDomain([NaN, null, undefined, Infinity, 0, 2], "mean", true);
    expect(dom).toEqual([0, 2]);
  });
  it("a measured variable uses the middle 90 % and a tied window falls back to the full range", () => {
    expect(scaleDomain([10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20], "mean", false).dom[0]).toBeGreaterThanOrEqual(10);
    const t = scaleDomain([5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 9], "mean", false).dom;
    expect(t[1]).toBeGreaterThan(t[0]);
    expect(scaleDomain([7, 7, 7], "mean", false).dom[1]).toBeGreaterThan(7);
  });
  it("is the same for the same full data whatever the view, and the unclipped case is not flagged", () => {
    const full = [0, 0, 1, 2, 3];
    expect(scaleDomain(full, "mean", true)).toEqual(scaleDomain([...full], "mean", true));
    expect(scaleDomain([0, 1], "mean", true).clipped).toBe(false);
  });
});
describe("fmtSig", () => {
  it("keeps three significant digits and drops trailing zeros", () => {
    expect(fmtSig(86 / 34394)).toBe("0.0025");
    expect(fmtSig(0.15)).toBe("0.15");
    expect(fmtSig(1.35)).toBe("1.35");
    expect(fmtSig(12.345)).toBe("12.3");
    expect(fmtSig(0.05)).toBe("0.05");
    expect(fmtSig(0)).toBe("0");
    expect(fmtSig(1234.5)).toBe("1,235");
    expect(fmtSig(null)).toBe("–");
  });
});
describe("FULL_EXTENT", () => { it("opens every filter the scale must ignore", () => { expect(FULL_EXTENT.quarter_filter).toBe("TRUE"); expect(FULL_EXTENT.ym1).toBeGreaterThan(FULL_EXTENT.ym0); }); });
