// the Data preview's columns (Betty 2026-11-28). The preview leads with the ones that matter for what is picked. A column
// the whole file has empty, or one the person unticks, is left out of the preview and the download (Betty 2026-11-30).
// Pure, so tests/previewcols.test.ts holds the rules.

export const PREVIEW_ROWS = 5;

const PLACE = ["year", "cruise_key", "line", "station"];
const WATER = [...PLACE, "datetime", "depth_min_m", "depth_max_m", "measurement_type", "value", "units", "measurement_qual"];
const SPECIES = [...PLACE, "scientific_name", "life_stage", "value", "units", "tow_type", "density_per_10m2", "density_per_1000m3", "density_per_km2"];

/** datasets whose rows read differently from the rest of their realm. A column named here that the release does not
 *  carry (species_code) shows once the rows have it */
const BY_DATASET: Record<string, string[]> = {
  // pooled-region phytoplankton: placed by position, not a station; the depth and the quality flag matter
  calcofi_phytoplankton: ["year", "cruise_month", "cruise_key", "latitude", "longitude", "depth_min_m", "depth_max_m", "species_code", "scientific_name", "value", "units", "measurement_qual"],
  // the underway egg pump: placed by time and position
  swfsc_cufes: ["year", "cruise_key", "datetime", "latitude", "longitude", "scientific_name", "life_stage", "value", "units", "density_per_1000m3"],
};

export interface PreviewPick {
  realm: "bio" | "env";
  datasets: string[];          // the dataset_key values in the file
  columns: string[];           // every column of the file, in file order
  filled: ReadonlySet<string>; // the columns with at least one value anywhere in the file
}

export function previewColumns(p: PreviewPick): string[] {
  const own = p.datasets.length === 1 ? BY_DATASET[p.datasets[0]] : undefined;
  const want = [...(own ?? (p.realm === "bio" ? SPECIES : WATER))];
  const has = (c: string) => p.columns.includes(c) && p.filled.has(c);
  // no station line on any row: say where by position instead
  if (want.includes("line") && !has("line") && !has("station")) want.splice(want.indexOf("line"), 2, "latitude", "longitude");
  if (p.datasets.length > 1) want.unshift("dataset_key");
  // what the person added to the view: the region each row is in, and a second variable's mean
  if (has("region_name")) want.splice(want.indexOf("cruise_key") + 1, 0, "region_name");
  want.push(...p.columns.filter((c) => c.endsWith("_hex_mean") && c !== "hex_mean"));
  return [...new Set(want)].filter((c) => has(c) || (c === "value" && p.columns.includes(c)));
}

/** every column of the file in the order the preview shows them: the leading ones, then the rest that hold something,
 *  then the empty ones, each group in file order */
export function allColumns(lead: string[], columns: string[], filled: ReadonlySet<string>): string[] {
  const rest = columns.filter((c) => !lead.includes(c));
  return [...lead, ...rest.filter((c) => filled.has(c)), ...rest.filter((c) => !filled.has(c))];
}

/** the ticks a person has changed: column → in (true) or out (false). A column not named here follows the default */
export type ColumnPick = Record<string, boolean>;
const ALWAYS = new Set(["obs_id", "dataset_key", "value"]);   // in unless unticked, even when empty: what a row is

/** the columns the download carries, in file order: by default the ones holding something; a person's tick wins either
 *  way. Never none: a file needs a column */
export function keptColumns(columns: string[], filled: ReadonlySet<string>, pick: ColumnPick = {}): string[] {
  const kept = columns.filter((c) => pick[c] ?? (filled.has(c) || ALWAYS.has(c)));
  return kept.length ? kept : columns;
}

/** one line under the table where a dataset's values need it */
export function previewNote(p: Pick<PreviewPick, "realm" | "datasets">, shown: string[]): string | null {
  if (p.datasets.includes("calcofi_phytoplankton")) return "A value of −1 means seen but not counted.";
  if (p.realm === "bio" && shown.some((c) => c.startsWith("density_per_"))) return "value is the raw count; the density columns are standardized.";
  return null;
}
