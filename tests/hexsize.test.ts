// the hexagon sizes (src/state.ts): what each label says, the finest size on offer for the data plotted, and the size in
// force — the chosen one held to that limit and never written back to the link (the Explorer's hexRes, the Query
// Builder's hexUsed). And the Area: a one-hexagon area from a finer size than the one in force is left out (src/area.ts)
import { afterEach, describe, expect, it, vi } from "vitest";
import { getHexagonEdgeLengthAvg, getResolution, latLngToCell } from "h3-js";
import { DEFAULTS, RES_KM, LONG_SAMPLE_DS, effectiveRes, finestFor, finestRes, fromUrl, plottedDatasets, toUrl, type Sel } from "../src/state";
import { areaAtRes, areaToUrl, parseArea } from "../src/area";

const FARALLON = "farallon_bird-mammal", EDNA = "calcofi_2022-edna", ICHTHYO = "swfsc_ichthyo";

describe("RES_KM — the width across, flat side to flat side", () => {
  it("is √3 × the H3 average edge length, to two figures", () => {
    for (const res of [3, 4, 5, 6, 7]) {
      const width = Math.sqrt(3) * getHexagonEdgeLengthAvg(res, "km");
      expect(RES_KM[res]).toBe(`~${Number(width.toPrecision(2))} km`);
    }
  });
  it("is not the corner-to-corner width (2 × the edge), which is about 15 % more", () => {
    for (const res of [3, 4, 5, 6, 7]) expect(Number((2 * getHexagonEdgeLengthAvg(res, "km")).toPrecision(2))).toBeGreaterThan(parseFloat(RES_KM[res].slice(1)));
  });
  it("the download column's number is the label without its ~ and unit", () => {
    expect([3, 4, 5, 6, 7].map((r) => RES_KM[r].replace(/[~ km]/g, ""))).toEqual(["120", "45", "17", "6.5", "2.4"]);
  });
});

describe("finestRes / finestFor — the finest size the plotted data supports", () => {
  it("6 (6.5 km) once a long-sample dataset is plotted, else 7 (2.4 km)", () => {
    expect(LONG_SAMPLE_DS.has(FARALLON)).toBe(true);
    expect(finestRes([FARALLON])).toBe(6);
    expect(finestRes([EDNA, FARALLON])).toBe(6);
    expect(finestRes([ICHTHYO])).toBe(7);
    expect(finestRes([])).toBe(7);
  });
  it("only once what is plotted is settled: one dataset shown, or several combined", () => {
    expect(finestFor([FARALLON], false)).toBe(6);
    expect(finestFor([EDNA, FARALLON], false)).toBe(7);   // two hold the pick and the one to show is not chosen yet
    expect(finestFor([EDNA, FARALLON], true)).toBe(6);    // combined: both are drawn
    expect(finestFor([], false)).toBe(7);                 // the pick's rows are not in yet
  });
});

describe("plottedDatasets — the datasets a species pick draws", () => {
  const rows = [{ dataset_key: FARALLON, life_stage: null }, { dataset_key: EDNA, life_stage: null }];
  it("those holding the pick at the chosen stage, cut to the ones switched on", () => {
    expect(plottedDatasets(rows, null, null)).toEqual([FARALLON, EDNA]);
    expect(plottedDatasets(rows, null, [EDNA])).toEqual([EDNA]);
    expect(plottedDatasets(rows, null, [ICHTHYO])).toEqual([]);   // a dataset carried over from another pick
  });
  it("one stage: only the datasets with rows of it", () => {
    const fish = [{ dataset_key: ICHTHYO, life_stage: "larva" }, { dataset_key: ICHTHYO, life_stage: "juvenile" }, { dataset_key: FARALLON, life_stage: null }];
    expect(plottedDatasets(fish, "larva", null)).toEqual([ICHTHYO]);
    expect(plottedDatasets(fish, null, null)).toEqual([FARALLON]);
  });
  it("eggs and larvae are ticked boxes: both ticked is both, none ticked lists every dataset", () => {
    const eggs = [{ dataset_key: ICHTHYO, life_stage: "larva" }, { dataset_key: "swfsc_cufes", life_stage: "egg" }];
    expect(plottedDatasets(eggs, "egg,larva", null)).toEqual([ICHTHYO, "swfsc_cufes"]);
    expect(plottedDatasets(eggs, "egg", null)).toEqual(["swfsc_cufes"]);
    expect(plottedDatasets(eggs, "none", null)).toEqual([ICHTHYO, "swfsc_cufes"]);
  });
});

describe("effectiveRes — the size in force", () => {
  it("the chosen size, held to the finest on offer", () => {
    expect(effectiveRes(7, 6)).toBe(6);
    expect(effectiveRes(7, 7)).toBe(7);
    expect(effectiveRes(5, 6)).toBe(5);
    expect(effectiveRes(3, 7)).toBe(3);
  });
  it("comes back with the next pick, because the choice was never overwritten", () => {
    const chosen = 7;
    expect(effectiveRes(chosen, finestFor([FARALLON], false))).toBe(6);
    expect(effectiveRes(chosen, finestFor([ICHTHYO], false))).toBe(7);
  });
});

describe("a Farallon pick at 2.4 km is not a history step", () => {
  let pushes: string[] = [], replaces: string[] = [];
  const at = (search: string) => {
    vi.stubGlobal("location", { pathname: "/explore/", search });
    vi.stubGlobal("history", {
      pushState: (_: unknown, __: string, url: string) => { pushes.push(url); at(url.slice(url.indexOf("?"))); },
      replaceState: (_: unknown, __: string, url: string) => { replaces.push(url); at(url.slice(url.indexOf("?"))); },
    });
  };
  afterEach(() => { vi.unstubAllGlobals(); pushes = []; replaces = []; });

  it("the link keeps res=7 while the map draws 6.5 km, and nothing is pushed when the pick's rows arrive", () => {
    at("?lens=hex&res=7&taxon=worms:137094");
    const opened: Sel = fromUrl();
    expect(opened.res).toBe(7);
    // the slice answers: the app fills in the stage, the units and the dataset the pick opens on (App.tsx slice effect)
    const settled: Sel = { ...opened, stage: null, den: "raw", datasets: [FARALLON] };
    const plotted = plottedDatasets([{ dataset_key: FARALLON, life_stage: null }], settled.stage, settled.datasets);
    expect(effectiveRes(settled.res, finestFor(plotted, settled.pool))).toBe(6);
    toUrl(settled);
    expect(pushes).toEqual([]);
    expect(replaces).toHaveLength(1);
    expect(replaces[0]).toContain("res=7");
    // Back to this entry reads the same state back in: no clamp to re-apply, so no entry is pushed again
    const back = fromUrl();
    expect(back.res).toBe(7);
    toUrl(back);
    expect(pushes).toEqual([]);
  });
  it("choosing another size is still a step", () => {
    at("?lens=hex&res=7&taxon=worms:137094&den=raw&datasets=farallon_bird-mammal");
    toUrl({ ...fromUrl(), res: 5 });
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toContain("res=5");
  });
});

describe("areaAtRes — a one-hexagon area and the size in force", () => {
  const cell7 = latLngToCell(33, -120, 7), cell6 = latLngToCell(33, -120, 6), cell5 = latLngToCell(33, -120, 5);
  const hx = (c: string) => parseArea(`hx:${c}`);
  it("a hexagon from a finer size than the map draws is left out", () => {
    expect(getResolution(cell7)).toBe(7);
    expect(areaAtRes(hx(cell7), 6)).toBeNull();
    expect(areaAtRes(hx(cell6), 5)).toBeNull();
  });
  it("a hexagon at the size in force, or a broader one, stays", () => {
    expect(areaAtRes(hx(cell7), 7)).toEqual({ kind: "hex", cell: cell7 });
    expect(areaAtRes(hx(cell6), 6)).toEqual({ kind: "hex", cell: cell6 });
    expect(areaAtRes(hx(cell5), 6)).toEqual({ kind: "hex", cell: cell5 });
  });
  it("every other area is in force at any size, and no area is no area", () => {
    for (const a of ["std", "ln:90", "box:-121,32,-119,34"]) { const p = parseArea(a); expect(p).not.toBeNull(); expect(areaAtRes(p, 3)).toEqual(p); }
    expect(areaAtRes(null, 6)).toBeNull();
  });
  it("the link is untouched: the area parses back whole when its size is drawn again", () => {
    const a = hx(cell7);
    expect(areaAtRes(a, effectiveRes(7, finestFor([FARALLON], false)))).toBeNull();
    expect(areaToUrl(a)).toBe(`hx:${cell7}`);
    expect(areaAtRes(a, effectiveRes(7, finestFor([ICHTHYO], false)))).toEqual(a);
  });
});
