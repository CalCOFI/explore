// Venrick pooled-region phytoplankton (calcofi_phytoplankton): the one dataset the Explorer shows by region only.
// Samples from several stations were pooled before counting, so there is no station, hexagon, contour or section view,
// no depth choice and no mean / median / count to switch between: the person picks years, seasons, cruises and regions
// and takes the rows. Pure functions only (tests/phyto.test.ts); phytodata.ts reads the tables, phytoapp.tsx draws the
// panel's cards and phytomap.ts the four regions.

export const PHYTO_DK = "calcofi_phytoplankton";
/** the release tables this view needs. A release without them shows the dataset the ordinary way, as before */
export const PHYTO_TABLES = ["phyto_count", "phyto_group_sum", "phyto_species", "phyto_reference", "region"];
/** the provider writes a station as the line's whole number and the station: "83.41" is line 83.3, station 41 */
const LINES: Record<string, number> = { "77": 76.7, "80": 80, "83": 83.3, "87": 86.7, "90": 90, "93": 93.3 };
export function stationsOf(codes: string): { line: number; station: number }[] {
  return codes.split(",").flatMap((c) => { const [l, s] = c.trim().split("."); return LINES[l] != null && s ? [{ line: LINES[l], station: Number(s) }] : []; });
}
/** the same list as people read it, line then station: ["83.3 41", "83.3 51", "86.7 40", …]. A list not written that way is shown as it is */
export function stationWords(codes: string): string[] {
  const all = stationsOf(codes);
  if (all.length !== codes.split(",").length) return codes ? [codes] : [];
  return all.map((x) => `${x.line} ${x.station}`);
}
/** how many sums stand behind each entry of PARAMS, from the sum rows' group names (0 for the community) */
export const sumCounts = (groups: string[]): number[] => PARAMS.map((p) => (p.groups ? groups.filter((g) => p.groups!.includes(GROUPS.indexOf(g.trim()))).length : 0));
/** switch on only once the provider agrees: her species then leave the What picker and a species search finds Phytoplankton Composition */
export const HIDE_PHYTO_SPECIES: boolean = true;

export const UNITS = "cells/100 mL";
export const REGIONS = ["NE", "SE", "Alley", "Offshore"];
export const YEAR_GROUPS: [number, number][] = [[1996, 2012], [2012, 2018], [2019, 2022]];
export const SEASONS: [string, string][] = [["Winter", "Dec–Feb"], ["Spring", "Mar–May"], ["Summer", "Jun–Aug"], ["Fall", "Sep–Nov"]];
export const GROUPS = ["centric diatoms", "pennate diatoms", "thecate dinoflagellates", "athecate dinoflagellates", "coccolithophorids", "silicoflagellates", "misc. taxa"];
export interface Param { name: string; sub: string; groups: number[] | null }
export const PARAMS: Param[] = [
  { name: "Phytoplankton Composition", sub: "Species counts, all 5 groups · pooled regions", groups: null },
  { name: "Diatoms", sub: "Centric and pennate sums", groups: [0, 1] },
  { name: "Dinoflagellates", sub: "Thecate and athecate sums", groups: [2, 3] },
  { name: "Coccolithophores", sub: "Sum", groups: [4] },
  { name: "Silicoflagellates", sub: "Sum", groups: [5] },
  { name: "Miscellaneous taxa", sub: "Sum", groups: [6] },
];
export const PHYTO_NOTE = "Samples are pooled into four regions before counting. Read as community composition, not single-species abundance.";
export const CITE_FALLBACK = "CalCOFI - Scripps Institution of Oceanography, California Current Ecosystem LTER, and E. Venrick. 2023. Temporal and spatial changes of the abundance and species composition of phytoplankton in the California Current from samples collected aboard CalCOFI cruises from summer 1996 through 2022. ver 4. Environmental Data Initiative. https://doi.org/10.6073/pasta/60edabfbfd85c623fce05822befaa071";

// ── the What picker's keys ────────────────────────────────────────────────────
export const phytoKey = (i: number) => `phyto:${i}`;
export const phytoIndex = (key: string): number | null => { const m = /^phyto:(\d)$/.exec(key); return m && +m[1] < PARAMS.length ? +m[1] : null; };
export const parsePhytoParam = (v: string | null): number | null => (v != null && /^\d$/.test(v) && +v < PARAMS.length ? +v : null);

/** where the tables come from: the release when it has them; the local test files when asked for; else nowhere */
export type PhytoSource = "release" | "test";
export const phytoSourceOf = (tables: string[], testAsked: boolean): PhytoSource | null =>
  PHYTO_TABLES.every((t) => tables.includes(t)) ? "release" : testAsked ? "test" : null;

// ── the data ──────────────────────────────────────────────────────────────────
export interface Count { cruise: string; cruiseKey: string; sample: string; year: number; month: number; region: string; code: number; taxonKey: string; value: number | null; qual: string }
export interface Sum { cruise: string; year: number; month: number; region: string; group: string; value: number }
export interface Species { code: number; taxa: string; species: string; reference: string; notes: string }
export interface Ref { abbreviation: string; reference: string }
export interface Region { key: string; description: string; stations: string }
/** the columns only a release assigns to a row; absent in the test files */
export interface RowIds { obs_id: string; root_id: string; depth_bin: string; datetime: string; qual_ok: string; effort_class: string }
export interface PhytoData {
  source: PhytoSource; counts: Count[]; sums: Sum[]; species: Map<number, Species>; speciesRows: Species[]; refs: Ref[]; regions: Region[];
  ids: (RowIds | undefined)[] | null;   // parallel to counts
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => (v == null ? "" : String(v).trim());
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));
const order = (r: string) => REGIONS.indexOf(r);

/** the release's (or the test files') rows, typed, in reading order: year, month, region, species code */
export function shapeData(source: PhytoSource, t: { counts: Raw[]; sums: Raw[]; species: Raw[]; refs: Raw[]; regions: Raw[] }): PhytoData {
  const counts: Count[] = t.counts.map((r) => ({
    cruise: str(r.cruise_yymm).padStart(4, "0"), cruiseKey: str(r.cruise_key), sample: str(r.sample_key), year: Number(r.year), month: Number(r.month), region: str(r.region_key),
    code: Number(r.species_code), taxonKey: str(r.taxon_key), value: num(r.measurement_value), qual: str(r.measurement_qual),
  })).sort((a, b) => a.year - b.year || a.month - b.month || order(a.region) - order(b.region) || a.code - b.code || (a.value ?? -1) - (b.value ?? -1));
  const sums: Sum[] = t.sums.map((r) => ({
    cruise: str(r.cruise_yymm).padStart(4, "0"), year: Number(r.year), month: Number(r.month), region: str(r.region_key),
    group: str(r.taxon_group), value: Number(r.measurement_value),
  })).sort((a, b) => a.year - b.year || a.month - b.month || order(a.region) - order(b.region) || GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.value - b.value);
  const bySheet = (a: Raw, b: Raw) => Number(a.source_order ?? 0) - Number(b.source_order ?? 0);
  const speciesRows: Species[] = [...t.species].sort(bySheet).map((r) => ({ code: Number(r.species_code), taxa: str(r.taxa), species: str(r.species), reference: str(r.reference), notes: str(r.notes) }));
  const refs: Ref[] = [...t.refs].sort(bySheet).map((r) => ({ abbreviation: str(r.abbreviation), reference: str(r.reference) }));
  const regions: Region[] = t.regions.map((r) => ({ key: str(r.region_key), description: str(r.description), stations: str(r.station_codes) }))
    .filter((r) => order(r.key) >= 0).sort((a, b) => order(a.key) - order(b.key));
  return { source, counts, sums, species: new Map(speciesRows.map((s) => [s.code, s])), speciesRows, refs, regions, ids: null };
}

/** match the release's obs_bio rows to the counts, for obs_id and the other columns the release assigns. Identical rows
 *  are interchangeable; a count with no match keeps those columns blank */
export function matchIds(counts: Count[], obs: Raw[]): (RowIds | undefined)[] {
  const key = (sample: string, taxon: string, value: number | null, qual: string) => `${sample}|${taxon}|${value ?? ""}|${qual}`;
  const m = new Map<string, Raw[]>();
  for (const o of obs) {
    const k = key(str(o.sample_key ?? o.root_id), str(o.taxon_key), num(o.value), str(o.measurement_qual));
    const q = m.get(k); if (q) q.push(o); else m.set(k, [o]);
  }
  return counts.map((c) => {
    const o = m.get(key(c.sample, c.taxonKey, c.value, c.qual))?.pop();
    return o && { obs_id: str(o.obs_id), root_id: str(o.root_id), depth_bin: str(o.depth_bin), datetime: str(o.datetime), qual_ok: str(o.qual_ok), effort_class: str(o.effort_class) };
  });
}

// ── the filters (When · Where) ────────────────────────────────────────────────
export interface Filter { from: number; to: number; groups: number[]; seasons: number[]; cruises: string[]; regions: string[]; ym?: [number, number] }
export const yearsOf = (d: PhytoData) => [...new Set(d.counts.map((c) => c.year))].sort((a, b) => a - b);
export const defaultFilter = (years: number[]): Filter => ({ from: years[0] ?? 1996, to: years[years.length - 1] ?? 2022, groups: [0, 1, 2], seasons: [1, 2, 3, 4], cruises: [], regions: [...REGIONS] });
export const seasonOf = (month: number) => (month === 12 || month <= 2 ? 1 : month <= 5 ? 2 : month <= 8 ? 3 : 4);
type When = { year: number; month: number; region: string; cruise: string };
/** everything but the cruise pick: what the cruise list offers */
export const inWhen = (f: Filter) => (r: When) => r.year >= f.from && r.year <= f.to && f.groups.some((i) => r.year >= YEAR_GROUPS[i][0] && r.year <= YEAR_GROUPS[i][1])
  && (!f.ym || (r.year * 12 + r.month >= f.ym[0] && r.year * 12 + r.month <= f.ym[1])) && f.seasons.includes(seasonOf(r.month)) && f.regions.includes(r.region);

// ── the app's own When / Where, as this view's filter (the URL holds them: state.ts) ─────────────────────────────
export interface Choice { years: [number, number]; months: [number, number] | null; q: number[] | null; regions: string[] | null; cruises: string[] | null; groups: number[] | null }
export function filterOf(c: Choice, years: number[]): Filter {
  const first = years[0] ?? 1996, last = years[years.length - 1] ?? 2022;
  return { from: Math.max(c.years[0], first), to: Math.min(c.years[1], last), groups: c.groups ?? [0, 1, 2], seasons: c.q?.length ? c.q : [1, 2, 3, 4],
    cruises: c.cruises ?? [], regions: c.regions ?? [...REGIONS],
    ...(c.months ? { ym: [c.years[0] * 12 + c.months[0], c.years[1] * 12 + c.months[1]] as [number, number] } : {}) };
}
/** the year groups a range of years reaches */
export const groupsIn = (from: number, to: number) => YEAR_GROUPS.map((_, i) => i).filter((i) => YEAR_GROUPS[i][0] <= to && YEAR_GROUPS[i][1] >= from);
/** the Time card's bars: rows per year under every filter except the years themselves */
export function timeRows(d: PhytoData, f: Filter, p: Param): { year: number; n: number; n_samples: number; mean: null }[] {
  const w = inFilter({ ...f, from: -Infinity, to: Infinity, groups: [0, 1, 2], ym: undefined }), want = p.groups?.map((i) => GROUPS[i]);
  const by = new Map<number, { n: number; s: Set<string> }>();
  const add = (year: number, sample: string) => { const x = by.get(year) ?? { n: 0, s: new Set<string>() }; x.n++; x.s.add(sample); by.set(year, x); };
  if (p.groups) { for (const r of d.sums) if (w(r) && want!.includes(r.group)) add(r.year, `${r.cruise}|${r.region}`); }
  else for (const r of d.counts) if (w(r)) add(r.year, r.sample);
  return [...by].sort((a, b) => a[0] - b[0]).map(([year, x]) => ({ year, n: x.n, n_samples: x.s.size, mean: null }));
}
// the link's own three parameters (`pr=NE,SE`, `pcr=9608,1212`, `pyg=0,2`); null = everything
export const parseRegions = (v: string | null): string[] | null => { const x = (v ?? "").split(","), r = REGIONS.filter((k) => x.includes(k)); return r.length && r.length < REGIONS.length ? r : null; };
export const parseCruises = (v: string | null): string[] | null => { const r = [...new Set((v ?? "").split(",").filter((c) => /^\d{2}(0[1-9]|1[0-2])$/.test(c)))]; return r.length ? r : null; };
export const parseGroups = (v: string | null): number[] | null => { const r = [...new Set((v ?? "").split(",").filter((c) => /^[012]$/.test(c)).map(Number))].sort(); return r.length && r.length < 3 ? r : null; };
export const inFilter = (f: Filter) => { const w = inWhen(f); return (r: When) => w(r) && (!f.cruises.length || f.cruises.includes(r.cruise)); };

/** a year-group chip: on / off, never all off; From and To follow the chips */
export function toggleGroup(f: Filter, i: number, years: number[]): Filter {
  const groups = f.groups.includes(i) ? (f.groups.length > 1 ? f.groups.filter((g) => g !== i) : f.groups) : [...f.groups, i].sort();
  const from = Math.max(years[0], Math.min(...groups.map((g) => YEAR_GROUPS[g][0]))), to = Math.min(years[years.length - 1], Math.max(...groups.map((g) => YEAR_GROUPS[g][1])));
  return { ...f, groups, from, to };
}
/** From / To: the chips light for the groups the range reaches */
export function setRange(f: Filter, k: "from" | "to", y: number): Filter {
  const next = { ...f, [k]: y };
  if (next.from > next.to) { if (k === "from") next.to = y; else next.from = y; }
  next.groups = YEAR_GROUPS.map((_, i) => i).filter((i) => YEAR_GROUPS[i][0] <= next.to && YEAR_GROUPS[i][1] >= next.from);
  return next;
}
/** a season: turning the last one off brings all four back (as in the rest of the app) */
export function toggleSeason(f: Filter, q: number): Filter {
  const s = f.seasons.includes(q) ? f.seasons.filter((x) => x !== q) : [...f.seasons, q].sort();
  return { ...f, seasons: s.length ? s : [1, 2, 3, 4] };
}
/** a region: on / off, never all off */
export function toggleRegion(f: Filter, r: string): Filter {
  const on = f.regions.includes(r);
  return { ...f, regions: on ? (f.regions.length > 1 ? f.regions.filter((x) => x !== r) : f.regions) : REGIONS.filter((x) => x === r || f.regions.includes(x)) };
}

const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const cruiseYear = (c: string) => (+c.slice(0, 2) >= 50 ? 1900 : 2000) + +c.slice(0, 2);
export const cruiseName = (c: string) => `${MONTHS[+c.slice(2)] ?? ""} ${cruiseYear(c)}`;
/** the cruises left to add under the other filters, newest first; the search reads "Aug 1996" or "1996-08" */
export function cruiseChoices(d: PhytoData, f: Filter, search: string): { cruise: string; regions: string[] }[] {
  const w = inWhen(f), by = new Map<string, Set<string>>();
  for (const rows of [d.counts, d.sums] as When[][]) for (const r of rows) if (w(r) && !f.cruises.includes(r.cruise)) (by.get(r.cruise) ?? by.set(r.cruise, new Set()).get(r.cruise)!).add(r.region);
  const t = search.trim().toLowerCase();
  return [...by].map(([cruise, rg]) => ({ cruise, regions: REGIONS.filter((r) => rg.has(r)) }))
    .filter((x) => !t || `${cruiseName(x.cruise)} ${cruiseYear(x.cruise)}-${x.cruise.slice(2)}`.toLowerCase().includes(t))
    .sort((a, b) => cruiseYear(b.cruise) - cruiseYear(a.cruise) || +b.cruise.slice(2) - +a.cruise.slice(2));
}

export function yearsLabel(f: Filter, years: number[]): string {
  const runs: [number, number][] = [], w = (y: number) => y >= f.from && y <= f.to && f.groups.some((i) => y >= YEAR_GROUPS[i][0] && y <= YEAR_GROUPS[i][1]);
  for (const y of years) { if (!w(y)) continue; const r = runs[runs.length - 1]; if (r && y === r[1] + 1) r[1] = y; else runs.push([y, y]); }
  return runs.map(([a, b]) => (a === b ? String(a) : `${a}–${b}`)).join(", ");
}
export const regionsLabel = (f: Filter) => (f.regions.length === REGIONS.length ? "4 pooled regions" : f.regions.join(", "));
export const seasonsLabel = (f: Filter) => (f.seasons.length === 4 ? "" : f.seasons.map((q) => SEASONS[q - 1][0]).join(", "));
export const cruisesLabel = (f: Filter) => (!f.cruises.length ? "" : f.cruises.length <= 2 ? f.cruises.map(cruiseName).join(", ") : `${f.cruises.length} cruises`);
export const selectionLabel = (p: Param, f: Filter, years: number[]) => [p.name, regionsLabel(f), yearsLabel(f, years), seasonsLabel(f), cruisesLabel(f)].filter(Boolean).join(" · ");
export function fileStem(d: PhytoData, f: Filter, release: string): string {
  const y = yearsLabel(f, yearsOf(d)).replace(/–/g, "-").replace(/, /g, "_");
  const r = f.regions.length === REGIONS.length ? "" : "_" + f.regions.join("-");
  const s = f.seasons.length === 4 ? "" : "_" + seasonsLabel(f).toLowerCase().replace(/, /g, "-");
  const c = !f.cruises.length ? "" : f.cruises.length <= 2 ? "_cruise-" + f.cruises.join("-") : `_${f.cruises.length}cruises`;
  return `${d.source === "test" ? "TEST_" : ""}calcofi_phytoplankton_${y}${r}${s}${c}${d.source === "test" ? "" : `_${release}`}`;
}

// ── the files ─────────────────────────────────────────────────────────────────
/** observations.csv: the Explorer's standard columns, in its order, then region, region_name and species_code */
export const OBS_COLS = ("obs_id dataset_key root_id grid_key site_key line station cruise_key latitude longitude datetime year quarter depth_min_m depth_max_m depth_bin "
  + "taxon_key life_stage measurement_type units value measurement_qual qual_ok tow_type std_haul_factor prop_sorted volume_sampled_m3 density_per_10m2 density_per_1000m3 "
  + "effort_class hex7 cruise_month season_year sample_id scientific_name common_name region region_name species_code").split(" ");
export type OutRow = Record<string, string | number | null | undefined>;

/** one count as a download row. Position columns stay blank: the sample is a pool of stations, not a place. The release
 *  keeps a representative point per region (the station app needs it); it is not where the water was taken */
export function obsRow(d: PhytoData, i: number): OutRow {
  const c = d.counts[i], x = d.ids?.[i];
  return {
    obs_id: x?.obs_id, dataset_key: PHYTO_DK, root_id: x?.root_id, cruise_key: c.cruiseKey, datetime: x?.datetime,
    year: c.year, quarter: seasonOf(c.month), depth_min_m: 5, depth_max_m: 15, depth_bin: x?.depth_bin,
    taxon_key: c.taxonKey, measurement_type: "phytoplankton_abundance", units: UNITS, value: c.value, measurement_qual: c.qual,
    qual_ok: x ? x.qual_ok : "true", effort_class: x?.effort_class, cruise_month: c.month, season_year: c.month === 12 ? c.year + 1 : c.year,
    sample_id: x?.root_id, scientific_name: d.species.get(c.code)?.species, region: "Venrick regions", region_name: c.region, species_code: c.code,
  };
}
export const pickedIndexes = (d: PhytoData, f: Filter): number[] => { const w = inFilter(f), out: number[] = []; d.counts.forEach((c, i) => { if (w(c)) out.push(i); }); return out; };

export const SUM_COLS = ["year", "cruise_month", "region_name", "taxon_group", "value", "units"];
export function sumRows(d: PhytoData, f: Filter, p: Param): OutRow[] {
  const w = inFilter(f), want = p.groups?.map((i) => GROUPS[i]);
  return d.sums.filter((s) => w(s) && (!want || want.includes(s.group)))
    .map((s) => ({ year: s.year, cruise_month: s.month, region_name: s.region, taxon_group: s.group, value: s.value, units: UNITS }));
}
export const REG_COLS = ["Abbreviation", "Explanation", "CalCOFI Grid Stations"];
export const CODE_COLS = ["Code", "Taxa", "Species", "Reference", "Notes"];
export const REF_COLS = ["Abbreviation", "Reference"];
export const regRows = (d: PhytoData): OutRow[] => d.regions.map((r) => ({ Abbreviation: r.key, Explanation: r.description, "CalCOFI Grid Stations": r.stations }));
export const codeRows = (d: PhytoData): OutRow[] => d.speciesRows.map((s) => ({ Code: s.code, Taxa: s.taxa, Species: s.species, Reference: s.reference, Notes: s.notes }));
export const refRows = (d: PhytoData): OutRow[] => d.refs.map((r) => ({ Abbreviation: r.abbreviation, Reference: r.reference }));

export const csvCell = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** a CSV in chunks, so 150,000 rows need not be one string */
export function csvParts(cols: string[], rows: Iterable<OutRow>): string[] {
  const parts = [cols.map(csvCell).join(",") + "\n"]; let buf: string[] = [];
  for (const r of rows) { buf.push(cols.map((c) => csvCell(r[c])).join(",")); if (buf.length === 5000) { parts.push(buf.join("\n") + "\n"); buf = []; } }
  if (buf.length) parts.push(buf.join("\n") + "\n");
  return parts;
}
export function* obsRows(d: PhytoData, idx: number[]): Generator<OutRow> { for (const i of idx) yield obsRow(d, i); }

/** RFC 4180, enough for the test files: quoted fields, doubled quotes, commas and line breaks inside quotes */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch !== '"') cell += ch; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return head ? body.map((r) => Object.fromEntries(head.map((h, j) => [h, r[j] ?? ""]))) : [];
}

// ── the preview ───────────────────────────────────────────────────────────────
export const PREVIEW_ROWS = 5;
const LEAD = ["year", "cruise_month", "cruise_key", "region_name", "latitude", "longitude", "depth_min_m", "depth_max_m", "species_code", "scientific_name", "value", "units", "measurement_qual"];
/** the standard columns a pooled sample has nothing for */
const BLANK = ["grid_key", "site_key", "line", "station", "latitude", "longitude", "life_stage", "tow_type", "std_haul_factor", "prop_sorted", "volume_sampled_m3", "density_per_10m2", "density_per_1000m3", "hex7", "common_name"];
/** every column of observations.csv: the ones that matter first, then the other filled ones, then the empty ones */
export function previewOrder(d: PhytoData, idx: number[]): string[] {
  // the columns obsRow() never writes are not waited for, so the scan can stop early
  const never = new Set([...BLANK, ...(d.ids ? [] : ["obs_id", "root_id", "depth_bin", "datetime", "effort_class", "sample_id"])]);
  const filled = new Set<string>(["value"]), open = new Set(OBS_COLS.filter((c) => !never.has(c)));
  for (const i of idx) {
    if (!open.size) break;
    const r = obsRow(d, i);
    for (const c of open) if (r[c] != null && r[c] !== "") { filled.add(c); open.delete(c); }
  }
  const lead = LEAD.filter((c) => filled.has(c)), rest = OBS_COLS.filter((c) => !lead.includes(c));
  return [...lead, ...rest.filter((c) => filled.has(c)), ...rest.filter((c) => !filled.has(c))];
}

export const DICT: Record<string, string> = {
  obs_id: "observation id in the release", dataset_key: "the dataset the row comes from", root_id: "the root sample the row belongs to", sample_id: "the pooled sample the counts count",
  grid_key: "blank: samples are pooled across stations", site_key: "blank: samples are pooled across stations", line: "blank: samples are pooled across stations", station: "blank: samples are pooled across stations",
  cruise_key: "cruise id; blank where the month has no single cruise", latitude: "blank: samples are pooled by region", longitude: "blank: samples are pooled by region", datetime: "blank: not in the source",
  year: "the cruise's year", quarter: "the cruise's season: 1 = Dec–Feb, 2 = Mar–May, 3 = Jun–Aug, 4 = Sep–Nov", depth_min_m: "top of the sample, m (generally about 5–15 m)", depth_max_m: "bottom of the sample, m (generally about 5–15 m)",
  depth_bin: "the sample's 10 m depth bin, m", taxon_key: "taxon id (worms:<AphiaID>)", scientific_name: "the name as written in the provider's Species Codes sheet; blank for codes the sheet does not define", common_name: "common name",
  life_stage: "life stage", measurement_type: "what value measures", units: "the units of value", value: "cells per 100 mL in the pooled sample; 0 = not seen; blank where measurement_qual is -1",
  measurement_qual: "-1 = seen but not counted", qual_ok: "passed the release's quality check", tow_type: "not used", std_haul_factor: "not used", prop_sorted: "not used", volume_sampled_m3: "not used",
  density_per_10m2: "not used", density_per_1000m3: "not used", effort_class: "what the row can be standardized to", hex7: "blank: samples are pooled by region",
  cruise_month: "the cruise's month", season_year: "the season's year (December counts toward the next winter)", region: "the region set",
  region_name: "pooled region: NE, SE, Alley or Offshore (data/reference/venrick_regions.csv)", species_code: "the provider's species code (data/reference/venrick_species_codes.csv)",
  taxon_group: "one of the provider's seven groups",
};

export const undefinedCodes = (d: PhytoData) => [...new Set(d.counts.map((c) => c.code))].filter((c) => !d.species.has(c)).sort((a, b) => a - b);

export function readme(d: PhytoData, p: Param, f: Filter, release: string, nObs: number, url: string): string {
  const test = d.source === "test" ? "**TEST FILE.** Built from the provider's workbooks to try the app before the release has these tables. Not a CalCOFI release; do not share or cite.\n\n" : "";
  return `# CalCOFI Explorer: Phytoplankton${d.source === "test" ? "" : ` · ${release}`}

${test}Selection: ${selectionLabel(p, f, yearsOf(d))}
View: ${url}
Rows in observations.csv: ${nObs.toLocaleString("en-US")}

${PHYTO_NOTE}

- data/observations/observations.csv: one row per species code, cruise and region. All species listed, zeros included. Unsampled (-13 in the source) is left out.
- value is blank and measurement_qual is -1 where a species was seen but not counted.
- Units are ${UNITS}. Samples are from about 5-15 m. latitude and longitude are blank: a region's samples are pooled.
- data/observations/group_sums.csv: the provider's own group sums, kept apart so they are not counted twice. In 2019-2022, 52 sums include the -1 flags (low by 1-3) and 7 athecate sums count code 178 twice.
- data/reference/: the provider's Regions, Species Codes and Species Code References tables.
- Cruises 0704, 1202 and 1203 appear twice in the source. Identical repeats are dropped; rows that differ are both kept.
- Species codes ${undefinedCodes(d).join(", ")} are not defined in the source.
`;
}

/** the zip's files. The citation and the release's registry rows come from the app (cite.ts, the loaded tables) */
export interface BundleExtra { release: string; url: string; citationMd: string; datasetCsv: string; measurementCsv: string }
export function bundleFiles(d: PhytoData, p: Param, f: Filter, x: BundleExtra): Record<string, string[]> {
  const idx = pickedIndexes(d, f), codes = [...new Set(idx.map((i) => d.counts[i].code))].sort((a, b) => a - b);
  const taxonOf = new Map<number, string>(); for (const c of d.counts) taxonOf.set(c.code, c.taxonKey);
  const table = (cols: string[], rows: OutRow[]) => csvParts(cols, rows);
  return {
    "README.md": [readme(d, p, f, x.release, idx.length, x.url)],
    "CITATION.md": [x.citationMd],
    "data/observations/observations.csv": csvParts(OBS_COLS, obsRows(d, idx)),
    "data/observations/column_dictionary.csv": table(["column", "description"], OBS_COLS.map((c) => ({ column: c, description: DICT[c] ?? "" }))),
    "data/observations/group_sums.csv": table(SUM_COLS, sumRows(d, f, p)),
    "data/reference/dataset.csv": [x.datasetCsv],
    "data/reference/measurement_type.csv": [x.measurementCsv],
    "data/reference/taxon.csv": table(["species_code", "taxon_key", "scientific_name"], codes.map((c) => ({ species_code: c, taxon_key: taxonOf.get(c), scientific_name: d.species.get(c)?.species }))),
    "data/reference/venrick_regions.csv": table(REG_COLS, regRows(d)),
    "data/reference/venrick_species_codes.csv": table(CODE_COLS, codeRows(d)),
    "data/reference/venrick_species_references.csv": table(REF_COLS, refRows(d)),
  };
}
