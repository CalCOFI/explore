// the Data preview leads with the columns that matter for the pick (src/previewcols.ts)
import { describe, expect, it } from "vitest";
import { allColumns, keptColumns, previewColumns, previewNote } from "../src/previewcols";

const ALL = ["obs_id", "dataset_key", "cruise_key", "line", "station", "latitude", "longitude", "datetime", "year", "depth_min_m", "depth_max_m",
  "life_stage", "measurement_type", "units", "value", "measurement_qual", "tow_type", "density_per_10m2", "density_per_1000m3", "scientific_name", "region_name"];
const filled = (...empty: string[]) => new Set(ALL.filter((c) => !empty.includes(c)));
const water = { realm: "env" as const, datasets: ["calcofi_bottle"], columns: ALL };
const tows = { realm: "bio" as const, datasets: ["swfsc_ichthyo"], columns: ALL };

describe("preview columns", () => {
  it("water leads with place, depth and the value", () => {
    expect(previewColumns({ ...water, filled: filled("region_name") })).toEqual(
      ["year", "cruise_key", "line", "station", "datetime", "depth_min_m", "depth_max_m", "measurement_type", "value", "units", "measurement_qual"]);
  });
  it("net tows show the tow and density columns", () => {
    const c = previewColumns({ ...tows, filled: filled("region_name") });
    expect(c).toContain("tow_type"); expect(c).toContain("density_per_10m2"); expect(c).not.toContain("depth_min_m");
  });
  it("leaves out a column the whole file has empty", () => {
    expect(previewColumns({ ...water, filled: filled("region_name", "measurement_qual") })).not.toContain("measurement_qual");
  });
  it("keeps value even when empty", () => {
    expect(previewColumns({ ...water, filled: filled("value") })).toContain("value");
  });
  it("uses position where no row has a station line", () => {
    const c = previewColumns({ ...water, filled: filled("line", "station") });
    expect(c).toContain("latitude"); expect(c).not.toContain("line");
  });
  it("adds the region after the cruise when the view has one", () => {
    const c = previewColumns({ ...tows, filled: filled() });
    expect(c.indexOf("region_name")).toBe(c.indexOf("cruise_key") + 1);
  });
  it("names the dataset first when several are in the file", () => {
    expect(previewColumns({ ...water, datasets: ["a", "b"], filled: filled() })[0]).toBe("dataset_key");
  });
  it("keeps every column of the file: leading, then filled, then empty", () => {
    expect(allColumns(["c"], ["a", "b", "c", "d"], new Set(["b", "c", "d"]))).toEqual(["c", "b", "d", "a"]);
  });
  it("phytoplankton has its own columns and note", () => {
    const p = { realm: "bio" as const, datasets: ["calcofi_phytoplankton"], columns: ALL, filled: filled("region_name") };
    const c = previewColumns(p);
    expect(c).toContain("measurement_qual"); expect(c).not.toContain("tow_type"); expect(c).not.toContain("species_code");
    expect(previewNote(p, c)).toMatch(/seen but not counted/);
  });
});

describe("the download's columns", () => {
  const cols = ["obs_id", "dataset_key", "value", "tow_type", "measurement_qual"];
  const some = new Set(["dataset_key", "value", "tow_type"]);
  it("leaves out a column empty throughout, and keeps what a row is", () => {
    expect(keptColumns(cols, some)).toEqual(["obs_id", "dataset_key", "value", "tow_type"]);
  });
  it("a tick wins either way", () => {
    expect(keptColumns(cols, some, { tow_type: false, measurement_qual: true })).toEqual(["obs_id", "dataset_key", "value", "measurement_qual"]);
  });
  it("is never empty", () => {
    expect(keptColumns(["a"], new Set(["a"]), { a: false })).toEqual(["a"]);
  });
});
