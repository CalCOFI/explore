// detections only (the 2022 eDNA survey, wording.ts detectionsOnly): one water sample (a filter) holds up to three records
// of a species — the detection itself and a read count per test — so the records (n = count(obs_id)) outnumber the
// samples, and "1 detection = its DNA was found in 1 water sample". The short-beaked common dolphin (worms:137094) read
// "56 detections" on the map and in the Time panel over "28 samples with a detection" on the download line, and the five
// stations sampled without one were drawn as 0 and written to the CSV as zero rows. These fixtures pin what the view
// draws now: samples with a record (n_found), with the zero-filled samples left out whatever "Include zeros" says.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { render } from "../src/sqltpl";
import { detectionCount, detectionRow, detectionsOnly, foundText, sampleKind, zerosLine } from "../src/wording";
import { openDuck, type Duck } from "./helpers/duck";

const EDNA = "calcofi_2022-edna", DOLPHIN = "worms:137094", FISH = "worms:126422";
let db: Duck;
const row = (id: number, root: number, filter: string, grid: string, lat: number, taxon: string, type: string, v: number, hex: string) =>
  `(${id}::BIGINT, '${EDNA}', ${root}, '${EDNA}:filter:${filter}', '${grid}', '${grid}', '2022-10-33UD', ${lat}::DOUBLE, -120.0::DOUBLE, TIMESTAMP '2022-10-20', 2022::SMALLINT, 4::TINYINT,
    10.0::DOUBLE, 10.0::DOUBLE, 1::INTEGER, '${taxon}', NULL::VARCHAR, '${type}', '${type === "edna_presence" ? "dimensionless" : "reads"}', ${v}::DOUBLE, NULL::VARCHAR, TRUE,
    NULL::VARCHAR, NULL::DOUBLE, NULL::DOUBLE, NULL::DOUBLE, NULL::DOUBLE, NULL::DOUBLE, 'other_unit', ${hex}::UBIGINT)`;
beforeAll(async () => {
  db = await openDuck();
  // station A: filter F1 had the dolphin (the detection + one read count), filter F2 only a fish
  // station B: filters F3 (the detection + both read counts) and F4 (the detection alone) had the dolphin
  // station C: filter F5 only a fish — sampled, no dolphin
  const A = "617733122422996991", B = "617733122423259135", C = "617733122423521279";
  db.exec(`CREATE TABLE obs AS SELECT * FROM (VALUES ${[
    row(1, 1, "F1", "st55-ln80", 33.0, DOLPHIN, "edna_presence", 1, A), row(2, 1, "F1", "st55-ln80", 33.0, DOLPHIN, "edna_reads_dloop", 58601, A),
    row(3, 2, "F2", "st55-ln80", 33.0, FISH, "edna_presence", 1, A),
    row(4, 3, "F3", "st60-ln80", 33.5, DOLPHIN, "edna_presence", 1, B), row(5, 3, "F3", "st60-ln80", 33.5, DOLPHIN, "edna_reads_dloop", 3296, B), row(6, 3, "F3", "st60-ln80", 33.5, DOLPHIN, "edna_reads_12s", 12, B),
    row(7, 4, "F4", "st60-ln80", 33.5, DOLPHIN, "edna_presence", 1, B),
    row(8, 5, "F5", "st70-ln80", 34.0, FISH, "edna_presence", 1, C),
  ].join(", ")}) t(obs_id, dataset_key, root_id, sample_key, grid_key, site_key, cruise_key, latitude, longitude, datetime, year, quarter, depth_min_m, depth_max_m,
    depth_bin, taxon_key, life_stage, measurement_type, units, value, measurement_qual, qual_ok, tow_type, std_haul_factor, prop_sorted, volume_sampled_m3,
    density_per_10m2, density_per_1000m3, effort_class, hex7)`);
  db.exec(render("slice_bio", { src: "obs", taxon: DOLPHIN, net_key: "sample_key" }));
});
afterAll(() => db.close());

// the app's params for this pick: the raw value, no life stage; `zeros` is the setting in force (App.tsx zerosOn)
const P = { val: "value", ym0: 194901, ym1: 202612, quarter_filter: "TRUE", d0: 0, d1: 500, stage: null, dataset_filter: "TRUE", zeros: false, hex: "printf('%x', hex7)" };
const byKey = <T extends Record<string, any>>(rows: T[], k: string) => rows.slice().sort((a, b) => String(a[k]).localeCompare(String(b[k])));

describe("detectionsOnly — which picks are drawn as detections", () => {
  it("every dataset in view records a detection or nothing", () => {
    expect(sampleKind([EDNA])).toBe("presence");
    expect(detectionsOnly([EDNA])).toBe(true);
  });
  it("not a mix with a counted dataset, a counted dataset alone, or nothing in view yet", () => {
    expect(detectionsOnly([EDNA, "swfsc_ichthyo"])).toBe(false);
    expect(detectionsOnly(["farallon_bird-mammal"])).toBe(false);
    expect(detectionsOnly([])).toBe(false);
  });
});

describe("the slice: five samples, three with the dolphin, six records", () => {
  it("each filter is a sample; the two without the dolphin are zero-filled", () => {
    expect(db.exec("SELECT count(*) AS rows, count(obs_id) AS records, count(DISTINCT sample_id) AS samples FROM slice")[0]).toEqual({ rows: 8, records: 6, samples: 5 });
  });
  it("with zeros counted (what the view used to draw): 6 'detections', and stations A and C carry a 0 sample", () => {
    expect(db.exec(render("count", { ...P, zeros: true }))[0]).toEqual({ n: 6, n_samples: 5, n_found: 3 });
    expect(byKey(db.exec(render("station", { ...P, zeros: true })), "grid_key").map(({ grid_key, n, n_samples, n_found }) => ({ grid_key, n, n_samples, n_found }))).toEqual([
      { grid_key: "st55-ln80", n: 2, n_samples: 2, n_found: 1 }, { grid_key: "st60-ln80", n: 4, n_samples: 2, n_found: 2 }, { grid_key: "st70-ln80", n: 0, n_samples: 1, n_found: 0 }]);
  });
});

describe("what a detection-only view draws: samples with a record, no zeros", () => {
  it("count.sql (the title, the download line): 3 detections, not 6 records", () => {
    const ct = db.exec(render("count", P))[0];
    expect(ct).toEqual({ n: 6, n_samples: 3, n_found: 3 });
    expect(detectionCount(ct)).toBe(3);
    expect(foundText("sample", ct, false)).toBe("found in 3 samples");
  });
  it("station.sql: the station sampled without a detection is not drawn; the others count their samples", () => {
    const st = byKey(db.exec(render("station", P)).map(detectionRow), "grid_key");
    expect(st.map(({ grid_key, n }) => ({ grid_key, n }))).toEqual([{ grid_key: "st55-ln80", n: 1 }, { grid_key: "st60-ln80", n: 2 }]);
  });
  it("hex.sql: the same two places and counts", () => {
    const hx = db.exec(render("hex", { ...P, tbl: "slice" })).map(detectionRow);
    expect(hx.map((r) => r.n).sort()).toEqual([1, 2]);
  });
  it("years.sql (the Time panel): 3 in 2022 — the template has no n_found, so its samples are the ones with a record", () => {
    const yr = db.exec(render("years", { ...P, bin: "year" }));
    expect(yr).toHaveLength(1);
    expect(yr[0]).toMatchObject({ year: 2022, n: 6, n_samples: 3 });
    expect(detectionRow(yr[0]).n).toBe(3);
  });
  it("cruise.sql and cruise_samples.sql: the cruise holds 3, each cast its own samples", () => {
    expect(detectionRow(db.exec(render("cruise", P))[0])).toMatchObject({ cruise_key: "2022-10-33UD", n: 3 });
    const cs = byKey(db.exec(render("cruise_samples", { ...P, cruise: "2022-10-33UD" })).map(detectionRow), "root_id");
    expect(cs.map(({ root_id, n }) => ({ root_id, n }))).toEqual([{ root_id: 1, n: 1 }, { root_id: 3, n: 1 }, { root_id: 4, n: 1 }]);
  });
  it("the map adds up to the title: stations, hexagons and years all sum to count.sql's n_found", () => {
    const sum = (rows: any[]) => rows.map(detectionRow).reduce((k, r) => k + r.n, 0);
    const total = Number(db.exec(render("count", P))[0].n_found);
    expect([sum(db.exec(render("station", P))), sum(db.exec(render("hex", { ...P, tbl: "slice" }))), sum(db.exec(render("years", { ...P, bin: "year" })))]).toEqual([total, total, total]);
  });
  it("the download's rows: every one is a record, none a zero-filled sample", () => {
    const s = render("count", P), where = s.slice(s.indexOf("WHERE") + 5).trim();
    expect(db.exec(`SELECT count(*) AS rows, count(*) FILTER (WHERE obs_id IS NULL OR value = 0) AS zero_rows FROM slice WHERE ${where}`)[0]).toEqual({ rows: 6, zero_rows: 0 });
  });
});

describe("detectionCount / detectionRow / foundText", () => {
  it("samples with a record first, then the samples of a zeros-left-out query, then the records", () => {
    expect(detectionCount({ n: 56, n_samples: 47, n_found: 28 })).toBe(28);
    expect(detectionCount({ n: 56, n_samples: 28 })).toBe(28);
    expect(detectionCount({ n: 4 })).toBe(4);
    expect(detectionCount(null)).toBe(0);
  });
  it("a row keeps everything but its n", () => {
    expect(detectionRow({ grid_key: "a", n: 4, n_samples: 2, n_found: 2, mean: 1 })).toEqual({ grid_key: "a", n: 2, n_samples: 2, n_found: 2, mean: 1 });
  });
  it("the count line: found in K of N with zeros counted, found in K without", () => {
    expect(foundText("sample", { n: 31, n_samples: 1204, n_found: 30 }, true)).toBe(`found in 30 of ${(1204).toLocaleString()} samples`);
    expect(foundText("sample", { n: 56, n_samples: 28, n_found: 28 }, false)).toBe("found in 28 samples");
    expect(foundText("transect", { n: 1, n_samples: 1, n_found: 1 }, false)).toBe("found in 1 transect");
    expect(foundText("tow", { n: 1, n_samples: 1, n_found: 1 }, true)).toBe("found in 1 of 1 tow");
  });
});

describe("zerosLine — the bundle README's line follows the setting in force", () => {
  it("zeros counted", () => expect(zerosLine(true, true)).toBe("a sample without the species counts as 0"));
  it("left out by the person (zeros=0 in the link)", () => expect(zerosLine(false, false)).toContain("(zeros=0)"));
  it("left out because the data records detections only: no zeros=0 in the link to point at", () => {
    expect(zerosLine(true, false)).toContain("detections only");
    expect(zerosLine(true, false)).not.toContain("zeros=0");
  });
});
