import { describe, expect, it } from "vitest";
import { defaults, fromLine, rowsOf, rowTag, versionWords } from "../src/builder/rows";
import type { ListItem } from "../src/builder/data";

const sp = (ds: string, key = "worms:1", label = "Northern Anchovy"): ListItem => ({ realm: "bio", id: `bio:${ds}:${key}`, key, dataset: ds, category: "", label, sub: "Engraulis mordax", members: [], units: null, stages: [], n: 1 });
const env = (ds: string, key: string, label = "Oxygen"): ListItem => ({ realm: "env", id: `env:${ds}:${key}`, key, dataset: ds, category: "", label, sub: null, members: [key], units: null, stages: [], n: 1 });
const name = (k: string) => ({ ichthyo: "Ichthyoplankton", cufes: "CUFES fish eggs", ctd: "CTD Cast Files", btl: "Bottle" }[k] ?? k);

describe("one row per species or measurement (Betty 2026-11-18, option D)", () => {
  it("a species in two datasets is one row; ticking it takes both", () => {
    const [r] = rowsOf([sp("ichthyo"), sp("cufes")]);
    expect(r.items.length).toBe(2);
    expect(defaults(r)).toEqual(["bio:ichthyo:worms:1", "bio:cufes:worms:1"]);
    expect(rowTag(r, name)).toBe("2 datasets");
    expect(fromLine(r, new Set(defaults(r)), name)).toBe("From Ichthyoplankton and CUFES fish eggs");
    expect(fromLine(r, new Set(["bio:ichthyo:worms:1"]), name)).toBe("From Ichthyoplankton only");
  });
  it("nine oxygen versions of one dataset are one row; ticking it takes the averaged, station-corrected one", () => {
    const keys = ["oxygen_ml_l_1", "oxygen_ml_l_1_cruise_corr", "oxygen_ml_l_1_sta_corr", "oxygen_ml_l_2", "oxygen_ml_l_ave_cruise_corr", "oxygen_ml_l_ave_sta_corr", "oxygen_umol_kg_ave_sta_corr", "oxygen_umol_kg_1", "oxygen_saturation_1"];
    const rows = rowsOf([...keys.map((k) => env("ctd", k)), env("btl", "oxygen_btl_ml_l")]);
    expect(rows.length).toBe(1);
    expect(defaults(rows[0])).toEqual(["env:ctd:oxygen_ml_l_ave_sta_corr", "env:btl:oxygen_btl_ml_l"]);
    expect(rowTag(rows[0], name)).toBe("2 datasets · 10 versions");
  });
  it("a version in words", () => {
    expect(versionWords("oxygen_ml_l_ave_sta_corr")).toBe("Average of both sensors, station-corrected · ml/L");
    expect(versionWords("oxygen_umol_kg_1")).toBe("Sensor 1, uncorrected · µmol/kg");
    expect(versionWords("salinity_2_corr", "PSU")).toBe("Sensor 2, corrected · PSU");
    expect(versionWords("temperature")).toBeNull();
  });
  it("different species of one name stay apart (two taxa called Octopus)", () => {
    expect(rowsOf([sp("ichthyo", "worms:1", "Octopus"), sp("ichthyo", "worms:2", "Octopus")]).length).toBe(2);
  });
});
