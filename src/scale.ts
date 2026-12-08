// the colour scale (Mark, 2026-11-12 meeting; Betty's brief 2026-11-24). A colour must mean the same value in every view of
// one variable, so the ramp's window is measured once from the variable's whole extent (every year, season, depth and area
// at that hexagon size) and only a "Rescale to current view" tick re-measures it from what is on the screen.
//  - a count-like bio variable starts at 0, so a hexagon with nothing found is the bottom of the ramp, never the middle;
//  - its top is the 95th percentile of the NONZERO places (most places are zero, so the percentile of all of them is 0 and
//    the whole map collapsed to "0 to 0");
//  - a window is never empty: a legend never reads "0 to 0".
import type { Stat } from "./state";

export interface ScaleDomain { dom: [number, number]; clipped: boolean; clippedLow?: boolean } // clipped: places above the top exist (the legend says "≥"); clippedLow: places below the bottom ("≤")

const sorted = (vals: (number | null | undefined)[]) => vals.filter((x): x is number => x != null && Number.isFinite(x)).sort((a, b) => a - b);
const pct = (v: number[], p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))];

/** the window to colour `vals` on. floorZero: values are counts or densities (never negative), so 0 is the bottom. */
export function scaleDomain(vals: (number | null | undefined)[], stat: Stat, floorZero: boolean): ScaleDomain {
  const v = sorted(vals);
  if (!v.length) return { dom: [0, 1], clipped: false };
  if (floorZero) {
    const nz = v.filter((x) => x > 0);
    if (!nz.length) return { dom: [0, 1], clipped: false }; // nothing found anywhere: a ramp with nothing on it
    const hi = pct(nz, 0.95);
    return { dom: [0, hi], clipped: nz[nz.length - 1] > hi };
  }
  // a measured quantity (temperature, salinity …): the middle 90 %; counts (stat n) start at 0
  let lo = stat === "n" ? 0 : pct(v, 0.05), hi = pct(v, 0.95);
  if (!(hi > lo)) { lo = Math.min(lo, v[0]); hi = Math.max(hi, v[v.length - 1]); } // heavy ties: fall back to the full range
  if (!(hi > lo)) hi = lo + 1;                                                    // one value everywhere: it sits at the bottom
  return { dom: [lo, hi], clipped: false };
}

/** a legend number to 3 significant digits, trailing zeros dropped: 0.0025, 0.15, 1.35, 12.3, 123, 1,230 (never "0.01" for 0.0025) */
export function fmtSig(v: number | null | undefined, sig = 3): string {
  if (v == null || !Number.isFinite(v)) return "–";
  if (v === 0) return "0";
  if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString("en-US");
  return Number(v.toPrecision(sig)).toLocaleString("en-US", { maximumSignificantDigits: sig });
}

/** the filters that must not move the scale (a year, a season, a depth band, an area, cruises): the full-extent query overrides them */
export const FULL_EXTENT = { ym0: 0, ym1: 999999, quarter_filter: "TRUE", d0: -1000, d1: 100000, area_filter: "TRUE", cruise_filter: "TRUE" } as const;
