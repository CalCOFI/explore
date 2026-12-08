import { asScientificOnly } from "../src/names";
import { listings, underHeads } from "../src/pickersort";
import { DATASET_HEADS, headFor, DATASET_SUBS, LIST_HEADS, METHOD_CATEGORIES, splitCategory } from "../src/categories";
// the pooled-region phytoplankton view's rules (src/phyto.ts): region only, her columns, her sums kept apart
import { describe, expect, it } from "vitest";
import {
  bundleFiles, cruiseChoices, csvParts, defaultFilter, fileStem, matchIds, OBS_COLS, obsRow, PARAMS, parseCsv, parsePhytoParam, phytoIndex, phytoSourceOf, PHYTO_TABLES,
  pickedIndexes, previewOrder, setRange, shapeData, sumRows, toggleGroup, toggleRegion, toggleSeason, yearsLabel, yearsOf,
  filterOf, groupsIn, parseCruises, parseGroups, parseRegions, timeRows,
} from "../src/phyto";
import { fromUrl, historyMode, resetPatch, toUrl, DEFAULTS } from "../src/state";
import { pooledStations, stationLonLat } from "../src/phytomap";
import { stationWords, sumCounts } from "../src/phyto";

const count = (cruise: string, region: string, code: number, value: string, qual = "") => ({ sample_key: `s:${cruise}_${region}`, cruise_yymm: cruise, cruise_key: "", year: (+cruise.slice(0, 2) >= 50 ? 1900 : 2000) + +cruise.slice(0, 2), month: +cruise.slice(2), region_key: region, species_code: code, taxon_key: `worms:${code}`, measurement_value: value, measurement_qual: qual });
const data = shapeData("release", {
  counts: [count("2001", "SE", 8, "", "-1"), count("9608", "Offshore", 316, "0"), count("9608", "NE", 316, "12.5"), count("1212", "NE", 316, "3")],
  sums: [{ cruise_yymm: "9608", year: 1996, month: 8, region_key: "NE", taxon_group: "pennate diatoms", measurement_value: 4 }, { cruise_yymm: "9608", year: 1996, month: 8, region_key: "NE", taxon_group: "coccolithophorids", measurement_value: 2 }],
  species: [{ species_code: 316, taxa: "diatom, centric", species: "Actinocyclus cf curvatulus", reference: "To", notes: "small, may vary", source_order: 1 }],
  refs: [{ abbreviation: "To", reference: "Tomas", source_order: 1 }],
  regions: [{ region_key: "Offshore", description: "o", station_codes: "77.80" }, { region_key: "NE", description: "n", station_codes: "83.41, 83.51" }],
});
const years = yearsOf(data), all = defaultFilter(years);

describe("availability", () => {
  it("shows only when the release has the tables, or the test files are asked for", () => {
    expect(phytoSourceOf(PHYTO_TABLES, false)).toBe("release");
    expect(phytoSourceOf(["obs_bio", "region"], false)).toBe(null);
    expect(phytoSourceOf(["obs_bio"], true)).toBe("test");
  });
  it("reads the picker key and the link", () => {
    expect([phytoIndex("phyto:0"), phytoIndex("phyto:5"), phytoIndex("phyto:6"), phytoIndex("worms:1")]).toEqual([0, 5, null, null]);
    expect([parsePhytoParam("2"), parsePhytoParam("9"), parsePhytoParam(null)]).toEqual([2, null, null]);
  });
  it("keeps the regions, cruises and year groups in the link, and Reset all clears only those", () => {
    (globalThis as any).location = { search: "?phyto=0&pr=SE,NE&pcr=9608,1212&pyg=0,2", pathname: "/" };
    const s = fromUrl();
    expect([s.phytoRegions, s.phytoCr, s.phytoGroups]).toEqual([["NE", "SE"], ["9608", "1212"], [0, 2]]);
    expect(toUrlString(s)).toContain("pr=NE,SE&pcr=9608,1212&pyg=0,2");
    const r = { ...s, ...resetPatch() };
    expect([r.phyto, r.phytoRegions, r.phytoCr, r.phytoGroups]).toEqual([0, null, null, null]);
    expect(toUrlString({ ...DEFAULTS, phytoRegions: ["NE"] })).not.toContain("pr=");
  });
  it("reads nonsense in the link as everything", () => {
    expect([parseRegions("x"), parseRegions("NE,SE,Alley,Offshore"), parseCruises("1313,abc"), parseGroups("0,1,2"), parseGroups("7")]).toEqual([null, null, null, null, null]);
  });
  it("keeps the view in the link and through Reset all", () => {
    (globalThis as any).location = { search: "?phyto=1", pathname: "/" };
    expect(fromUrl().phyto).toBe(1);
    expect(String(toUrlString({ ...DEFAULTS, phyto: 3 }))).toContain("phyto=3");
    expect("phyto" in resetPatch()).toBe(false);
  });
});

describe("filters", () => {
  it("orders rows by year, month, region as the provider lists them, code", () => {
    expect(data.counts.map((c) => `${c.cruise} ${c.region}`)).toEqual(["9608 NE", "9608 Offshore", "1212 NE", "2001 SE"]);
    expect(data.regions.map((r) => r.key)).toEqual(["NE", "Offshore"]);
  });
  it("never turns every year group, season or region off", () => {
    expect(toggleGroup({ ...all, groups: [1] }, 1, years).groups).toEqual([1]);
    expect(toggleSeason({ ...all, seasons: [2] }, 2).seasons).toEqual([1, 2, 3, 4]);
    expect(toggleRegion({ ...all, regions: ["SE"] }, "SE").regions).toEqual(["SE"]);
    expect(toggleRegion({ ...all, regions: ["SE"] }, "NE").regions).toEqual(["NE", "SE"]);
  });
  it("keeps From, To and the year groups together", () => {
    expect(toggleGroup(toggleGroup(all, 0, years), 1, years).from).toBe(2019);
    expect(setRange(all, "to", 2011).groups).toEqual([0]);
    expect(yearsLabel(toggleGroup(all, 1, years), years)).toBe("1996, 2012, 2020");
  });
  it("filters by season (December is winter), region and cruise", () => {
    expect(pickedIndexes(data, { ...all, seasons: [1] }).map((i) => data.counts[i].cruise)).toEqual(["1212", "2001"]);
    expect(pickedIndexes(data, { ...all, regions: ["SE"] }).length).toBe(1);
    expect(pickedIndexes(data, { ...all, cruises: ["9608"] }).length).toBe(2);
  });
  it("lists cruises newest first, searchable by name or year-month only", () => {
    expect(cruiseChoices(data, all, "").map((c) => c.cruise)).toEqual(["2001", "1212", "9608"]);
    expect(cruiseChoices(data, all, "2001").map((c) => c.cruise)).toEqual([]);
    expect(cruiseChoices(data, all, "1996-08").map((c) => c.cruise)).toEqual(["9608"]);
  });
});

describe("the app's When and Where", () => {
  const none = { years: [1949, 9999] as [number, number], months: null, q: null, regions: null, cruises: null, groups: null };
  it("opens on every year, season, cruise and region", () => {
    expect(filterOf(none, years)).toEqual({ from: 1996, to: 2020, groups: [0, 1, 2], seasons: [1, 2, 3, 4], cruises: [], regions: ["NE", "SE", "Alley", "Offshore"] });
  });
  it("shows no row for years outside the record", () => {
    expect(pickedIndexes(data, filterOf({ ...none, years: [1950, 1960] }, years)).length).toBe(0);
  });
  it("honours a month-resolved range left by another pick", () => {
    expect(pickedIndexes(data, filterOf({ ...none, years: [1996, 2012], months: [9, 12] }, years)).map((i) => data.counts[i].cruise)).toEqual(["1212"]);
  });
  it("lights the year groups a range reaches", () => {
    expect([groupsIn(2000, 2005), groupsIn(2012, 2012), groupsIn(2019, 2022)]).toEqual([[0], [0, 1], [2]]);
  });
  it("counts rows per year under every choice but the years", () => {
    const f = filterOf({ ...none, years: [2020, 2020], regions: ["NE"] }, years);
    expect(timeRows(data, f, PARAMS[0]).map((r) => [r.year, r.n, r.n_samples])).toEqual([[1996, 1, 1], [2012, 1, 1]]);
    expect(timeRows(data, f, PARAMS[1]).map((r) => [r.year, r.n])).toEqual([[1996, 1]]);
  });
});

describe("files", () => {
  const row = obsRow(data, 0);
  it("has the standard columns in order, then region, region_name and species_code", () => {
    expect(OBS_COLS.length).toBe(39);
    expect(OBS_COLS.slice(0, 3)).toEqual(["obs_id", "dataset_key", "root_id"]);
    expect(OBS_COLS.slice(-4)).toEqual(["common_name", "region", "region_name", "species_code"]);
  });
  it("leaves position blank and gives the depth, units and region", () => {
    expect([row.latitude, row.longitude, row.hex7, row.grid_key]).toEqual([undefined, undefined, undefined, undefined]);
    expect([row.depth_min_m, row.depth_max_m, row.units, row.region_name, row.species_code]).toEqual([5, 15, "cells/100 mL", "NE", 316]);
  });
  it("writes seen-but-not-counted as a blank value with the flag", () => {
    const r = obsRow(data, 3);
    expect([r.value, r.measurement_qual, r.scientific_name]).toEqual([null, "-1", undefined]);
  });
  it("leads the preview with what matters and ends with the empty columns", () => {
    const cols = previewOrder(data, pickedIndexes(data, all));
    expect(cols.slice(0, 4)).toEqual(["year", "cruise_month", "region_name", "depth_min_m"]);
    expect(cols.length).toBe(39);
    expect(cols.indexOf("latitude") > cols.indexOf("sample_id") || cols.indexOf("latitude") > cols.indexOf("units")).toBe(true);
  });
  it("keeps her group sums apart and narrows them for a total", () => {
    expect(sumRows(data, all, PARAMS[0]).length).toBe(2);
    expect(sumRows(data, all, PARAMS[1]).map((r) => r.taxon_group)).toEqual(["pennate diatoms"]);
  });
  it("round-trips commas and quotes", () => {
    const text = csvParts(["a", "b"], [{ a: 'x, "y"', b: null }]).join("");
    expect(parseCsv(text)).toEqual([{ a: 'x, "y"', b: "" }]);
  });
  it("packs the same files as the approved mockup", () => {
    const files = bundleFiles(data, PARAMS[0], all, { release: "v", url: "u", citationMd: "c", datasetCsv: "d", measurementCsv: "m" });
    expect(Object.keys(files)).toEqual(["README.md", "CITATION.md", "data/observations/observations.csv", "data/observations/column_dictionary.csv", "data/observations/group_sums.csv",
      "data/reference/dataset.csv", "data/reference/measurement_type.csv", "data/reference/taxon.csv", "data/reference/venrick_regions.csv", "data/reference/venrick_species_codes.csv", "data/reference/venrick_species_references.csv"]);
    expect(files["README.md"].join("")).toContain("Species codes 8 are not defined");
  });
  it("marks files made from test data", () => {
    expect(fileStem({ ...data, source: "test" }, all, "v1")).toMatch(/^TEST_/);
    expect(fileStem(data, all, "v1")).toMatch(/v1$/);
  });
  it("takes obs_id from the release's rows, one each", () => {
    const o = (id: number) => ({ obs_id: id, root_id: "s:9608_NE", taxon_key: "worms:316", value: 12.5, measurement_qual: null });
    expect(matchIds(data.counts, [o(7)]).map((x) => x?.obs_id)).toEqual(["7", undefined, undefined, undefined]);
  });
  it("lets Back return from the phytoplankton view", () => {
    expect(historyMode("", "phyto=0")).toBe("push");
    expect(historyMode("phyto=0", "")).toBe("push");
  });
});

function toUrlString(s: typeof DEFAULTS): string {
  let out = "";
  (globalThis as any).history = { replaceState: (_a: unknown, _b: unknown, u: string) => { out = u; }, pushState: (_a: unknown, _b: unknown, u: string) => { out = u; } };
  const r = toUrl(s) as unknown;
  return typeof r === "string" ? r : out;
}

describe("pooled stations", () => {
  it("reads the provider's codes as line and station", () => {
    expect(stationWords("83.41, 83.51, 87.40, 90.30, 90.37")).toEqual(["83.3 41", "83.3 51", "86.7 40", "90 30", "90 37"]);
    expect(stationWords("somewhere else")).toEqual(["somewhere else"]);
  });
  it("places every station, the ones with no grid cell included", () => {
    const at = pooledStations([{ key: "NE", description: "", stations: "83.41, 83.51, 90.37" }]);
    expect(at.length).toBe(3);
    expect(stationLonLat(80, 60).map((v) => v.toFixed(2))).toEqual(["-121.15", "34.15"]);
  });
});

describe("counts for the totals", () => {
  it("counts the sum rows behind each, both halves of diatoms and dinoflagellates", () => {
    expect(sumCounts(["centric diatoms", "pennate diatoms", "pennate diatoms", "misc. taxa"])).toEqual([0, 3, 0, 0, 0, 1]);
  });
});

describe("picker headers", () => {
  it("keeps each dataset under its own header and rows without one first", () => {
    const rows = [{ k: "groups", order: 1, heading: "G", d: "a" }, { k: "all", order: 0, heading: "S", d: "a" }, { k: "ifcb", d: "b" }, { k: "merged", d: "" }];
    const out = underHeads(rows, (r) => ({ a: "A", b: "B" })[r.d as "a" | "b"]);
    expect(out.map((r) => [r.item.k, r.head ?? "", r.sub ?? ""])).toEqual([["merged", "", ""], ["all", "A", "S"], ["groups", "", "G"], ["ifcb", "B", ""]]);
  });
});

describe("method categories", () => {
  it("lists an eDNA species under eDNA and keeps its own category", () => {
    const also = [{ category: "Genomics & eDNA", dataset: "calcofi_2022-edna" }];
    expect(listings(also, "Fish Eggs & Larvae")).toEqual([{ category: "Fish Eggs & Larvae" }, { category: "Genomics & eDNA", dataset: "calcofi_2022-edna" }]);
    expect(listings(also, "Genomics & eDNA")).toEqual([{ category: "Genomics & eDNA", dataset: "calcofi_2022-edna" }]);
    expect(listings(undefined, "Zooplankton")).toEqual([{ category: "Zooplankton" }]);
    expect(METHOD_CATEGORIES.has("Genomics & eDNA")).toBe(true);
  });
  it("heads the 2022 eDNA species, cetaceans then fish", () => {
    expect(DATASET_HEADS["calcofi_2022-edna"]).toBe("eDNA · Fish & Cetaceans");
    expect(DATASET_SUBS["calcofi_2022-edna"]("Mammalia")).toEqual({ heading: "Cetaceans · D-Loop Assay", order: 0 });
    expect(DATASET_SUBS["calcofi_2022-edna"]("Teleostei")).toEqual({ heading: "Fish · 12S Assay", order: 1 });
    expect(DATASET_SUBS["calcofi_2022-edna"]("Aves")).toBe(undefined);
  });
  it("heads the two zooplankton datasets", () => {
    expect(DATASET_HEADS["cce-lter_zooscan"]).toBe("ZooScan Digital Imaging");
    expect(DATASET_HEADS["cce-lter_zoodb"]).toBe("ZooDB Taxonomic Analysis");
  });
  it("leaves species in both unheaded, and keeps Crustacea under ZooScan", () => {
    expect(headFor(["cce-lter_zoodb", "cce-lter_zooscan"], "Zooplankton")).toBe(undefined);
    expect(headFor(["cce-lter_zooscan", "swfsc_ichthyo"], "Zooplankton")).toBe("ZooScan Digital Imaging");
    expect(headFor(["cce-lter_zooscan", "swfsc_ichthyo"], "Fish Eggs & Larvae")).toBe(undefined);
    expect(headFor(["swfsc_cufes", "swfsc_ichthyo"], "Fish Eggs & Larvae")).toBe(undefined);
    expect(headFor(["cdfw_dungeness-crab"], "Zooplankton")).toBe(undefined);
    expect(headFor(["calcofi_phyllosoma"], "Zooplankton")).toBe(undefined);
  });
});

describe("seabirds and marine mammals", () => {
  it("splits the survey's category by class, turtles with the mammals", () => {
    const c = "Seabirds & Marine Mammals";
    expect(splitCategory(c, "Aves", "Western Gull")).toBe("Seabirds");
    expect(splitCategory(c, "Mammalia", "Blue Whale")).toBe("Marine Mammals");
    expect(splitCategory(c, "—", "Loggerhead Turtle")).toBe("Marine Mammals");
    expect(splitCategory(c, "—", "Unidentified")).toBe(undefined);
    expect(splitCategory("Genomics & eDNA", "Mammalia", "Blue Whale")).toBe(undefined);
  });
});

describe("marine mammals header", () => {
  it("marks them as incidental sightings, in that list only", () => {
    expect(LIST_HEADS["Marine Mammals"]).toEqual({ dataset: "farallon_bird-mammal", head: "Encountered Incidentally · During Seabird Surveys" });
    expect(LIST_HEADS.Seabirds).toBe(undefined);
    expect(DATASET_HEADS["farallon_bird-mammal"]).toBe(undefined);
  });
});

describe("scientific names only (Mark Ohman, krill)", () => {
  const t = { scientific_name: "Euphausia pacifica", common_name: "Pacific krill", datasets: "cce-lter_euphausiids" };
  it("drops the common name for his dataset's species and keeps it for search", () => {
    expect(asScientificOnly(t)).toEqual({ ...t, common_name: null, sci_only: true, hidden_name: "Pacific krill" });
    expect(asScientificOnly(asScientificOnly(t)).hidden_name).toBe("Pacific krill");
    expect(asScientificOnly({ ...t, datasets: [{ dataset_key: "cce-lter_euphausiids" }] }).common_name).toBe(null);
  });
  it("leaves every other dataset's names alone", () => {
    const o = { scientific_name: "Engraulis mordax", common_name: "Northern anchovy", datasets: "swfsc_cufes,swfsc_ichthyo" };
    expect(asScientificOnly(o)).toBe(o);
  });
});
