// selection model = the URL (plan § Architecture). every lens is a pure function of the slice + this.
import { isEggLarva, isMultiStage, stageMatches, NO_STAGE } from "./stages";
import { parseCruises, parseGroups, parsePhytoParam, parseRegions } from "./phyto";
import type { IconName } from "./icons";
import type { ClimBase } from "./anomaly";
import { aliasLayers } from "./spatial_registry";
export type Lens = "station" | "hex" | "contour" | "cruise" | "region" | "section";
export type Interp = "idw" | "ok" | "tps";
export type Surface = "value" | "se" | "n" | "y0" | "y1" | "p05" | "p95" | "spread";
export type Grain = "station" | "site";
export type Realm = "bio" | "env";
export type Den = "per_10m2" | "per_1000m3" | "per_km2" | "raw";
export type Stat = "mean" | "med" | "n";

export interface Sel {
  lens: Lens;
  res: number;                 // hex resolution 3..7
  interp: Interp;              // contour lens: the interpolator (`interp=idw|ok|tps`; plan 2026-09-07 D31)
  surface: Surface;            // contour lens: which surface is drawn (`surface=value|se|n|y0|y1|p05|p95|spread`; D32)
  grain: Grain;                // contour lens: the station grid (one cell per grid_key) or every site (casts at their own positions) (`grain=`; D40)
  inputs: boolean | null;      // contour lens: draw the points the surface was fitted to (`inputs=on|off`); null = on for the station grid, off for the sites (D43)
  labels: boolean;             // contour lens: the level labels along the isolines (`labels=off`; on by default — D44)
  realm: Realm;
  taxon: string;               // bio: worms:217452
  var: string;                 // env: temperature | oxygen_ml_l
  var2: string | null;         // "Add a variable" (Ben's #3, Betty 2026-11-11): a second env variable, averaged into the same hexagons (`var2=`)
  color2: boolean;             // the hexagons coloured by the added variable, not the first pick (`color=var2`; only with var2, in Hexagons)
  stage: string | null;        // bio life stage; null = "let the picker default it" (D8 rule 4)
  den: Den | null;             // bio denominator; null = default per rule 4
  zeros: boolean;              // bio: a sample without the species counts as 0 (default); zeros=0 = zeros left out (the "Include zeros" switch is off)
  years: [number, number];
  months: [number, number] | null;  // month-level filter (D20): years=2015-04:2016-10; null = whole years
  q: number[] | null;          // season: quarters kept (q=1,2); null = all
  yview: [number, number] | null; // the year strip's zoom window in fractional years (yview=2005-2012); never the filter
  depth: [number, number];     // depth band, m (10 m bins)
  layer: string;               // region lens: one spatial layer (single-select, layers overlap)
  region: string | null;       // selected polygon
  line: number;                // section lens: CalCOFI line
  cruise: string | null;       // cruise + section lens
  cruises: string[] | null;    // the When step's cruise filter (`cr=2025-04-33RL,2019-01-33RL`, cruise keys); null = every cruise
  stat: Stat;
  anom: boolean;               // env, on ANOM_LENSES (section · hex · contour): the difference from the climatology (`anom=1`)
  base: ClimBase;              // the normal it subtracts: the cruise's month (default) or its quarter (`base=season`; anomaly.ts)
  tour: boolean;               // ?tour=off suppresses the opening morph, the welcome card and the tour
  tourOn: boolean;             // ?tour=on forces the welcome card (demos)
  modal: "sources" | null;     // a modal the URL asks for: `?modal=sources` opens Data Sources & Attribution (WS-A3).
                               // Only the sources modal round-trips — welcome/about/feedback are session state, and a
                               // `tour=off` screenshot must show no modal it did not ask for by name.
  release: string | null;      // ?release=vYYYY.MM.DD; null = latest.txt
  station: string | null;      // a selected grid cell (its coverage card)
  datasets: string[] | null;   // dataset filter (pills); null = every dataset in the slice
  pool: boolean;               // combine datasets (`datasets=all`, or a list of two or more): an explicit opt-in — by default the app shows ONE dataset, the one with the most data (review 2026-11-16)
  theme: "dark" | "light" | null;
  hide: PanelId[];             // folded rails (D11 rule 4: `hide=depth,years`, absent when it is the viewport default)
  max: PanelId | null;         // the maximized panel (`max=section`)
  map: [number, number, number] | null; // the map extent as lon,lat,zoom (`map=-121.5,33.2,5.1`); null = the grid's home view
  bathy: BathyPart[] | null;   // sea floor: null = the default (all three parts on); [] = off; else the subset shown (`bathy=relief,contours`)
  bathyo: number | null;       // sea-floor opacity 0–1 (`bathyo=0.6`); null = the theme default (0.7 dark · 1 light)
  land: boolean;               // `land=off`: the OSM land mask off (D47) — the sea floor and the data spill over the coast as before
  baseLabels: boolean;         // `basemap=nolabels`: CARTO's own text (place names, road names, POIs, water names) off — a data-centric view (Ben, 2026-09-09)
  basemapo: number | null;     // CARTO's text opacity 0.1–1 (`basemapo=0.4`); null = the theme default (0.6 dark · 0.7 light) — the labels are restyled quieter either way
  layers: LayerStyle[] | null; // visible boundary layers in DRAW ORDER, first on top (`layers=slug[:colour][:fill_opacity][:line_width],…`); null = the registry's defaults (defaultLayers()), `layers=off` = [] = none
  view3d: boolean;             // `view=3d`: the Sections lens (env) as a deck-only curtain scene (D28 reshaped)
  exag: number | null;         // vertical exaggeration for the 3-D scene, 10–150 (`exag=90`); null = 60
  cam: Cam | null;             // the 3-D camera as lon,lat,zoom,pitch,bearing (`cam=-121.2,32.6,7.6,55,-40`); null = the line's own framing; carried only with `view=3d`
  ramp: string | null;         // the data layer's colour ramp (`ramp=thermal`, `_r` reverses; src/ramps.ts); null = the variable's default
  data: boolean;               // `data=off`: the data layer hidden — the basemap, sea floor and boundaries alone
  datao: number | null;        // the data layer's opacity 0–1 (`datao=0.6`); null = 1
  lines: boolean;              // `lines=on`: the CalCOFI lines threaded through their stations and named at both ends, with or without Data (Erin, 2026-10-02)
  obs: string | null;          // `obs=on|<hex>`: every site in the selection as a dot of this colour, in any lens and with Data off (Erin, 2026-10-05); null = off
  phyto: number | null;        // `phyto=0..5`: the pooled-region phytoplankton dataset and which of its entries is the pick (phyto.ts PARAMS); null = off
  phytoRegions: string[] | null; // `pr=NE,SE`: its pooled regions; null = all four
  phytoCr: string[] | null;    // `pcr=9608,1212`: its cruises (year and month, as the provider writes them); null = every cruise
  phytoGroups: number[] | null; // `pyg=0,2`: its year groups; null = all three
  rescale: boolean;            // `rescale=on`: colour the map on the window of what is on the screen; off (default) = the variable's whole extent at this hexagon size, so a colour means the same value in every view (src/scale.ts)
  effort: boolean;             // `effort=on`: the survey effort (sample_track: on-effort segments and sight lines) of the selected datasets in the time window, whatever the taxon; off by default, and absent from a release with no sample_track
  strip: StripMode | null;     // the years strip's mode (`strip=mean|cruises`); null = observations. A welcome question needs it.
  tbin: "season" | "year";     // the strip's bin in mean ± se (`tbin=year`): a point per season (cruise quarter, the default — explore#21) or per year
  area: string | null;         // the Area filter (`area=std|std,ext|box:w,s,e,n|in:layer|name`, src/area.ts, explore#20); null = everywhere
}
export type StripMode = "n" | "mean" | "cruises";
/** one visible boundary layer's style (D24/D26): null field = the registry default */
export interface LayerStyle {
  id: string;                  // the registry dataset_id (unknown slugs are kept in state and ignored by the style — an older link survives a rename)
  color: string | null;        // hex6 (no #) = one colour for fill + line · pal1|pal2|pal3 = the by-name palette
  fillOpacity: number | null;  // 0–1, 2 dp (lines ignore it)
  lineWidth: number | null;    // 0.5–4 px, 0.5 steps (points read it as radius)
}
function parseLayerStyles(v: string | null): LayerStyle[] | null {
  if (v == null) return null;
  if (v === "off") return []; // explicitly none — the default is the registry's default-visible reference layers
  const out: LayerStyle[] = [];
  for (const e of v.split(",")) {
    const [id, c, o, w] = e.split(":");
    if (!id) continue;
    out.push({
      id,
      color: c && (/^[0-9a-fA-F]{6}$/.test(c) || /^pal[123]$/.test(c)) ? c : null,
      fillOpacity: o !== undefined && o !== "" && isFinite(+o) && +o >= 0 && +o <= 1 ? Math.round(+o * 100) / 100 : null,
      lineWidth: w !== undefined && w !== "" && isFinite(+w) && +w >= 0.5 && +w <= 4 ? Math.round(+w * 2) / 2 : null,
    });
  }
  return out.length ? out : null;
}
const fmtLayerStyles = (ls: LayerStyle[]) => ls.map((l) => {
  const f = [l.id, l.color ?? "", l.fillOpacity != null ? String(l.fillOpacity) : "", l.lineWidth != null ? String(l.lineWidth) : ""];
  while (f.length > 1 && f[f.length - 1] === "") f.pop();
  return f.join(":");
}).join(",");
/** the Observations layer's default colour (Erin, 2026-10-05: "a black dot") */
export const OBS_COLOR = "000000";
/** `obs=on` is black, `obs=<6 hex digits>` that colour; anything else (or absent) is off */
export function parseObs(v: string | null): string | null {
  if (v == null || v === "off" || v === "") return null;
  if (v === "on") return OBS_COLOR;
  return /^[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : null;
}
/** the sea floor's parts, in the URL's canonical order (D26) */
export type BathyPart = "relief" | "depth" | "contours";
export const BATHY_PARTS: BathyPart[] = ["relief", "depth", "contours"];
function parseBathyParts(v: string | null): BathyPart[] | null {
  if (v == null) return null;
  if (v === "off") return [];
  const parts = BATHY_PARTS.filter((x) => v.split(",").includes(x));
  return parts.length === 0 || parts.length === BATHY_PARTS.length ? null : parts; // garbage or "all three" = the default
}
/** the map's home view: the CalCOFI grid, lon · lat · zoom */
export const MAP_HOME: [number, number, number] = [-121.5, 33.2, 5.1];
/** the extent rounded the way the URL carries it (4 decimals of a degree ≈ 10 m; zoom to 2) */
export const roundMap = (v: [number, number, number]): [number, number, number] => [+v[0].toFixed(4), +v[1].toFixed(4), +v[2].toFixed(2)];
const sameMap = (a: [number, number, number] | null, b: [number, number, number] | null) => (!a && !b) || (!!a && !!b && roundMap(a).join() === roundMap(b).join());
/** the 3-D scene's camera: lon · lat · zoom · pitch (0–85°) · bearing (−180–180°, clockwise from north) */
export type Cam = [number, number, number, number, number];
/** the camera rounded the way the URL carries it (the extent's 4/2 decimals; pitch and bearing to 1) */
export const roundCam = (c: Cam): Cam => [+c[0].toFixed(4), +c[1].toFixed(4), +c[2].toFixed(2), +c[3].toFixed(1), +(((c[4] + 540) % 360) - 180).toFixed(1)];
export const sameCam = (a: Cam | null, b: Cam | null) => (!a && !b) || (!!a && !!b && roundCam(a).join() === roundCam(b).join());
const parseCam = (v: string | null): Cam | null => {
  if (!v) return null;
  const n = v.split(",").map(Number);
  if (n.length !== 5 || n.some((x) => !isFinite(x))) return null;
  if (Math.abs(n[0]) > 180 || Math.abs(n[1]) > 85 || n[2] < 3 || n[2] > 14 || n[3] < 0 || n[3] > 85) return null;
  return roundCam(n as Cam);
};
export type PanelId = "select" | "depth" | "years" | "section" | "cruise" | "station" | "timing" | "layers" | "depthtime" | "preview";
export const PANEL_IDS: PanelId[] = ["select", "depth", "years", "section", "cruise", "station", "timing", "layers", "depthtime", "preview"];
/** the folds a visit starts with: Depth is folded to its pill by default and SIGNALS when a pick is sampled at depth —
 *  it never opens itself (2026-09-06). The URL says `show=depth` for a visit that opened it, `hide=…` for the others.
 *  The depth × time anomaly card (explore#28, src/depthtime.ts) is folded to a pill the same way: `show=depthtime` opens
 *  it, so a permalink reproduces it, and a link from before it existed never does. */
export const DEFAULT_HIDE: PanelId[] = ["depth", "depthtime"];
/** the folds as the URL carries them: `show=` opens a default fold, `hide=` folds an open one; a `depth=` band with
 *  neither opens the Depth panel, because whoever shared the link had it open to brush it */
export function hideFromUrl(p: URLSearchParams): PanelId[] {
  const ok = (x: string): x is PanelId => (PANEL_IDS as string[]).includes(x);
  const list = (k: string) => (p.get(k) ?? "").split(",").filter(ok);
  if (!p.has("hide") && !p.has("show")) return p.has("depth") ? DEFAULT_HIDE.filter((x) => x !== "depth") : DEFAULT_HIDE;
  const show = new Set(list("show")), hide = new Set(list("hide"));
  return [...new Set([...DEFAULT_HIDE.filter((x) => !show.has(x)), ...hide])];
}

export const LENSES: Lens[] = ["station", "hex", "region", "contour", "cruise", "section"];
/** the lenses that can draw an env variable as the difference from its climatology (`anom=1`): the depth section, and
 *  the two map lenses that pool departures per cell (sql/anom_slice.sql) */
export const ANOM_LENSES: Lens[] = ["section", "hex", "contour"];
export const LENS_TITLE: Record<Lens, string> = {
  station: "Stations — what has been collected where",
  hex: "Hexagons — larval fish and oceanography by area",
  contour: "Contours — a surface interpolated between the stations, with its error",
  cruise: "Cruises — the ship steaming the grid",
  region: "Regions — summaries within management areas",
  section: "Sections — one line of stations: down the water column for a variable, year by year for an organism",
};
export const LENS_SHORT: Record<Lens, string> = {
  station: "Stations", hex: "Hexagons", contour: "Contours", cruise: "Cruises", region: "Regions", section: "Sections",
};
/** one plain line under the active lens (the light layout, 2026-09-06) */
export const LENS_DESC: Record<Lens, string> = {
  station: "what has been collected where — one dot per station, coloured by the summary",
  hex: "pooled into hexagons — smooths the sampling; pick the size",
  contour: "a surface between the stations — pick the method; see its error, its inputs and their years",
  cruise: "one voyage at a time, along its track",
  region: "averaged within a sanctuary, county or basin",
  // both realms in one line: env cuts depth on one cruise, bio has no depth axis (tows are depth-integrated) and cuts years
  section: "one line of stations, offshore on the left — depth on one cruise for a variable, year by year for an organism",
};
/** the statistic as the title sentence says it */
export const STAT_WORD: Record<Stat, string> = { mean: "mean", med: "median", n: "count of observations" };
export const LAYERS = ["Marine Protected Areas", "National Marine Sanctuaries", "CDFW Regions", "CA Counties"];
export const ENV_VARS_FALLBACK: Record<string, string> = { temperature: "Sea temperature (°C)", oxygen_ml_l: "Oxygen (ml/L)" };
export const VAL_COL: Record<Den, string> = { per_10m2: "density_per_10m2", per_1000m3: "density_per_1000m3", per_km2: "density_per_km2", raw: "value" };
/** how many records of a picker row a denominator can serve */
export const denN = (r: PickerRow, d: Den) => (d === "per_10m2" ? r.n_10m2 : d === "per_1000m3" ? r.n_1000m3 : d === "per_km2" ? (r.n_km2 ?? 0) : r.n);
export const DEN_LABEL: Record<Den, string> = {
  per_10m2: "per 10 m² of sea surface",
  per_1000m3: "per 1000 m³ strained",
  per_km2: "per km² surveyed",
  raw: "raw count",
};
// how each denominator is reached from a tow's own effort (sql/density.sql, the fixture calcofi4r / calcofi4py share).
// The standard haul factor is not a fourth denominator: it is the per-tow multiplier per 10 m² applies.
export const DEN_HOW: Record<Den, string> = {
  per_10m2: "count × standard haul factor ÷ proportion sorted — areal, depth-integrated: oblique and vertical tows (CalCOFI's larvae per 10 m²)",
  per_1000m3: "count ÷ proportion sorted ÷ volume strained × 1000 — volumetric: manta tows and any tow with a flowmeter",
  per_km2: "count ÷ area surveyed (transect length × strip width, km²) — Farallon Institute seabird and mammal transects",
  raw: "as counted — not standardized, so not comparable across gear or datasets",
};
// the one-line plain-words version the panel shows beside each choice (DEN_HOW, with its formula, is folded under "How these are calculated")
export const DEN_SHORT: Record<Den, string> = {
  per_10m2: "area: oblique and vertical tows",
  per_1000m3: "volumetric: manta tows and any tow with a flowmeter",
  per_km2: "area surveyed: seabird and mammal transects",
  raw: "as counted — not standardized, so not comparable across gear or datasets",
};
export const SHF_NOTE = "standard haul factor = 10 × tow depth (m) ÷ volume strained (m³): SWFSC's per-tow multiplier, carried per tow in the release (obs_bio.std_haul_factor) and kept in the download bundle's observations";
export const STAT_LABEL: Record<Stat, string> = { mean: "mean", med: "median", n: "observations" }; // "rows" is database-speak (D12)
export const INTERPS: Interp[] = ["tps", "ok", "idw"]; // the spline first: the default since explore#24
export const INTERP_LABEL: Record<Interp, string> = { idw: "IDW", ok: "kriging", tps: "spline" };
export const INTERP_WORD: Record<Interp, string> = { idw: "inverse-distance weighting", ok: "ordinary kriging", tps: "a thin-plate spline" };
export const INTERP_HOW: Record<Interp, string> = {
  idw: "inverse-distance weighting, power 1.3 — what the superseded Contour Explorer drew (terra::interpIDW); a weighted average, so no error surface",
  ok: "ordinary kriging — an exponential variogram fitted to the stations; the kriging standard deviation is the error surface",
  tps: "a thin-plate spline, mgcv's s(lon, lat) basis, the smoothing chosen by GCV — the GAM that calcofi4r::pts_to_contours_gam() fits; its standard error is the error surface (station grid only)",
};
export const GRAIN_LABEL: Record<Grain, string> = { station: "station grid", site: "every site" };
export const GRAIN_HOW: Record<Grain, string> = {
  station: "one point per grid cell (one cell per official station since v2026.10.04, plus the historical cells) — the smallest solve, every method",
  site: "one point per site — every cast, tow or site at its own position (to 0.01°), repeat occupations pooled — so the surface sees where the ship actually was; kriging and IDW use the 24 nearest per cell on 0.1° cells (a few seconds)",
};
export const SURFACES: Surface[] = ["value", "se", "n", "y0", "y1", "p05", "p95", "spread"];
export const SURFACE_LABEL: Record<Surface, string> = {
  value: "the statistic", se: "its error (SD of the estimate)", n: "observation density", y0: "first year sampled", y1: "last year sampled",
  p05: "5th percentile", p95: "95th percentile", spread: "spread (95th − 5th)",
};
/** the surface as the title sentence says it, after "showing" */
export const SURFACE_WORD: Record<Surface, string> = {
  value: "", se: "the error of the estimate", n: "how many observations each station holds", y0: "the first year each station was sampled", y1: "the last year each station was sampled",
  p05: "the 5th percentile at each station", p95: "the 95th percentile at each station", spread: "the spread between the 5th and 95th percentiles",
};
// hexagon WIDTH ACROSS (flat side to flat side), km: √3 × the H3 average edge length, to two figures (tests/hexsize.test.ts
// holds it to h3-js). The one list: the Explorer, its downloads and the Query Builder all read it.
// https://h3geo.org/docs/core-library/restable/
export const RES_KM: Record<number, string> = { 3: "~120 km", 4: "~45 km", 5: "~17 km", 6: "~6.5 km", 7: "~2.4 km" };
// datasets where one sample covers more than 2.4 km of ocean, so the finest hexagon would suggest detail the data does not
// have: seabird and mammal transects (3 km bins)
export const LONG_SAMPLE_DS: ReadonlySet<string> = new Set(["farallon_bird-mammal"]);
export const finestRes = (datasets: readonly string[]) => (datasets.some((d) => LONG_SAMPLE_DS.has(d)) ? 6 : 7);
/** the datasets a species pick draws: those holding it at the chosen life stage (App.tsx dsChoices: every row when no
 *  stage is ticked), cut to the ones switched on (`datasets` null = all of them) */
export function plottedDatasets(rows: readonly { dataset_key: string; life_stage: string | null }[], stage: string | null, datasets: readonly string[] | null): string[] {
  const ticked = isMultiStage(rows) || isEggLarva(rows);   // stages are ticked boxes (krill; fish eggs and larvae), else one stage
  const on = (st: string | null) => (ticked ? stage === NO_STAGE || stageMatches(st, stage) : st === (stage ?? null));
  return [...new Set(rows.filter((r) => on(r.life_stage ?? null)).map((r) => r.dataset_key))].filter((dk) => !datasets || datasets.includes(dk));
}
/** the finest hexagon on offer for what is plotted. Only once that is settled — the datasets combined (`pool`) or the one
 *  shown — so a pick still choosing its dataset never loses the finest size for a moment */
export const finestFor = (plotted: readonly string[], pool: boolean) => finestRes(pool || plotted.length === 1 ? plotted : []);
/** the hexagon size IN FORCE: the chosen one (`sel.res`, which the link carries), held to the finest on offer. Never
 *  written back to `sel`: the link keeps the choice, so Back is not a step the app re-makes and the size returns with the
 *  next pick (the Query Builder's hexUsed is the same rule) */
export const effectiveRes = (res: number, finest: number) => Math.min(res, finest);
export const NO_FINE_HEX = "Not available for this data. It is counted over stretches longer than this hexagon.";
export const LENS_ICON: Record<Lens, IconName> = { station: "lens-stations", hex: "lens-hexagons", contour: "lens-contours", cruise: "lens-cruises", region: "lens-regions", section: "lens-sections" };
export const RELEASE = "v2026.08.25";
export const DEFAULT_TAXON = "worms:217452"; // Pacific sardine
export const YEAR_OPEN = 9999; // "through the latest year in the release" until coverage.json says which

export const DEFAULTS: Sel = {
  lens: "station", res: 5, interp: "tps", surface: "value", grain: "site", inputs: null, labels: true, realm: "bio", taxon: DEFAULT_TAXON, var: "temperature", var2: null, color2: false,
  stage: null, den: null, zeros: true, years: [1949, YEAR_OPEN], months: null, q: null, yview: null, depth: [0, 500], layer: LAYERS[1], region: null, // sanctuaries read at the grid's zoom; MPAs are slivers
  line: 90, cruise: null, cruises: null, stat: "mean", anom: false, base: "month", tour: true, tourOn: false, modal: null, theme: null, release: null, station: null, datasets: null, pool: false,
  hide: DEFAULT_HIDE, max: null, map: null, bathy: null, bathyo: null, land: true, baseLabels: true, basemapo: null, layers: null, view3d: false, exag: null, cam: null, strip: null, tbin: "season", area: null, ramp: null, data: true, datao: null, lines: false, obs: null, effort: false, rescale: false, phyto: null, phytoRegions: null, phytoCr: null, phytoGroups: null,
};

/** "Reset all" (the lean panel's header): every filter and view setting back to its default — Stations, all years, seasons
 *  and depths, everywhere, every cruise, the default layers — keeping only what you chose to look at: the species or
 *  measurement with its life stage, units and zeros (they are part of What, review 2026-11-16: Reset dropped them), and the
 *  map's position. The added variable and the Lines layer go too (they were left behind). */
export function resetPatch(): Partial<Sel> {
  const d = DEFAULTS;
  return { cruises: null, lens: d.lens, res: d.res, interp: d.interp, surface: d.surface, grain: d.grain, inputs: d.inputs, labels: d.labels,
    years: d.years, months: d.months, q: d.q, yview: d.yview, depth: d.depth, layer: d.layer, region: d.region, line: d.line, cruise: d.cruise,
    stat: d.stat, anom: d.anom, base: d.base, datasets: d.datasets, area: d.area, station: d.station, view3d: d.view3d, obs: d.obs, strip: d.strip,
    tbin: d.tbin, effort: d.effort, data: d.data, lines: d.lines, var2: null, color2: false, pool: d.pool, phytoRegions: null, phytoCr: null, phytoGroups: null };
}

const num = (v: string | null, d: number) => (v != null && v !== "" && !isNaN(+v) ? +v : d);
const pair = (v: string | null, d: [number, number]): [number, number] => {
  if (!v) return d;
  const m = v.split(/[-–:]/).map(Number);
  return m.length === 2 && m.every((x) => !isNaN(x)) && m[0] !== m[1] ? [Math.min(m[0], m[1]), Math.max(m[0], m[1])] : d;
};

// years=1990-2000 (whole years), years=1973-1973 (one year: the ‹ › steps of explore#27 write it, and `pair` refuses
// equal ends) or years=2015-04:2016-10 (month-resolved, D20)
export function parseYears(v: string | null): { years: [number, number]; months: [number, number] | null } {
  const d = { years: DEFAULTS.years, months: null as [number, number] | null };
  if (!v) return d;
  const one = /^(\d{4})[-–:](\d{4})$/.exec(v);
  if (one) return { years: [Math.min(+one[1], +one[2]), Math.max(+one[1], +one[2])], months: null };
  const m = /^(\d{4})(?:-(\d{1,2}))?[:–](\d{4})(?:-(\d{1,2}))?$/.exec(v);
  if (m) {
    const y0 = +m[1], y1 = +m[3], m0 = m[2] ? Math.min(12, Math.max(1, +m[2])) : 1, m1 = m[4] ? Math.min(12, Math.max(1, +m[4])) : 12;
    const yrs: [number, number] = [Math.min(y0, y1), Math.max(y0, y1)];
    return { years: yrs, months: m0 === 1 && m1 === 12 ? null : [m0, m1] };
  }
  return { years: pair(v, DEFAULTS.years), months: null };
}
// map=lon,lat,zoom — the extent a shared link reopens at; anything malformed or off the globe is the home view
function parseMap(v: string | null): [number, number, number] | null {
  if (!v) return null;
  const m = v.split(",").map(Number);
  if (m.length !== 3 || m.some((x) => !Number.isFinite(x)) || Math.abs(m[0]) > 180 || Math.abs(m[1]) > 90 || m[2] < 0 || m[2] > 24) return null;
  return sameMap(m as [number, number, number], MAP_HOME) ? null : (m as [number, number, number]);
}
const fmtYears = (y: [number, number], m: [number, number] | null) => m ? `${y[0]}-${String(m[0]).padStart(2, "0")}:${y[1]}-${String(m[1]).padStart(2, "0")}` : `${y[0]}-${y[1]}`;

/** `datasets=`: absent = one dataset, the app's pick; `datasets=a` = that one; `datasets=all` = every dataset combined;
 *  `datasets=a,b` = those combined (a list of two or more is pooling, whichever layout wrote it) */
export function parseDatasets(v: string | null): { datasets: string[] | null; pool: boolean } {
  if (v === "all") return { datasets: null, pool: true };
  const ds = (v ?? "").split(",").filter(Boolean);
  return { datasets: ds.length ? ds : null, pool: ds.length > 1 };
}
export const datasetsParam = (s: Pick<Sel, "datasets" | "pool">): string | null => s.datasets?.length ? s.datasets.join(",") : s.pool ? "all" : null;

export function fromUrl(): Sel {
  const p = new URLSearchParams(location.search);
  const lens = (LENSES as string[]).includes(p.get("lens") ?? "") ? (p.get("lens") as Lens) : DEFAULTS.lens;
  const v = p.get("var");
  const den = p.get("den");
  const stat = p.get("stat");
  return {
    ...DEFAULTS,
    lens,
    res: Math.min(7, Math.max(3, num(p.get("res"), DEFAULTS.res))),
    interp: (INTERPS as string[]).includes(p.get("interp") ?? "") ? (p.get("interp") as Interp) : DEFAULTS.interp,
    surface: (SURFACES as string[]).includes(p.get("surface") ?? "") ? (p.get("surface") as Surface) : DEFAULTS.surface,
    grain: p.get("grain") === "station" || p.get("grain") === "site" ? (p.get("grain") as Grain) : DEFAULTS.grain,
    inputs: p.get("inputs") === "on" ? true : p.get("inputs") === "off" ? false : null,
    labels: p.get("labels") !== "off",
    realm: v ? "env" : "bio",
    taxon: p.get("taxon") ?? DEFAULTS.taxon,
    var: v ?? DEFAULTS.var,
    var2: p.get("var2") || null,
    color2: !!p.get("var2") && p.get("color") === "var2",
    stage: p.get("stage"),
    den: den && (den in VAL_COL) ? (den as Den) : null,
    zeros: p.get("zeros") !== "0",
    ...parseYears(p.get("years")),
    q: p.get("q") ? [...new Set(p.get("q")!.split(",").map(Number).filter((x) => x >= 1 && x <= 4))].sort() : null,
    yview: p.get("yview") ? pair(p.get("yview"), [0, 0]) : null,
    depth: pair(p.get("depth"), DEFAULTS.depth),
    layer: p.get("layer") || DEFAULTS.layer, // any layer the release intersected (sample_spatial); the Regions picker lists them
    region: p.get("region"),
    line: num(p.get("line"), DEFAULTS.line),
    cruise: p.get("cruise"),
    stat: stat && (stat in STAT_LABEL) ? (stat as Stat) : DEFAULTS.stat,
    anom: p.get("anom") === "1",
    base: p.get("base") === "season" ? "season" : "month",
    tour: p.get("tour") !== "off",
    tourOn: p.get("tour") === "on",
    modal: p.get("modal") === "sources" ? "sources" : null,
    release: p.get("release"),
    station: p.get("station"),
    ...parseDatasets(p.get("datasets")),
    theme: (p.get("theme") as Sel["theme"]) ?? null,
    hide: hideFromUrl(p),
    max: (PANEL_IDS as string[]).includes(p.get("max") ?? "") ? (p.get("max") as PanelId) : null,
    map: parseMap(p.get("map")),
    bathy: parseBathyParts(p.get("bathy")),
    bathyo: (v => v != null && v !== "" && isFinite(+v) && +v >= 0 && +v <= 1 ? Math.round(+v * 100) / 100 : null)(p.get("bathyo")),
    land: p.get("land") !== "off",
    baseLabels: p.get("basemap") !== "nolabels",
    basemapo: (v => v != null && v !== "" && isFinite(+v) && +v >= 0.1 && +v <= 1 ? Math.round(+v * 100) / 100 : null)(p.get("basemapo")),
    layers: aliasLayers(parseLayerStyles(p.get("layers"))), // a retired slug (noaa_aoa_socal) reads as its successor
    view3d: p.get("view") === "3d",
    exag: (v => v != null && isFinite(+v) && +v >= 10 && +v <= 150 ? Math.round(+v) : null)(p.get("exag")),
    cam: p.get("view") === "3d" ? parseCam(p.get("cam")) : null,
    strip: p.get("strip") === "mean" || p.get("strip") === "cruises" ? (p.get("strip") as StripMode) : null,
    tbin: p.get("tbin") === "year" ? "year" : "season",
    area: p.get("area") || null,
    cruises: (() => { const v = (p.get("cr") ?? "").split(",").filter((c) => /^\d{4}-\d{2}-[A-Za-z0-9]+$/.test(c)); return v.length ? v : null; })(),
    ramp: p.get("ramp") || null,
    data: p.get("data") !== "off",
    lines: p.get("lines") === "on",
    obs: parseObs(p.get("obs")),
    effort: p.get("effort") === "on",
    rescale: p.get("rescale") === "on",
    phyto: parsePhytoParam(p.get("phyto")),
    phytoRegions: parseRegions(p.get("pr")),
    phytoCr: parseCruises(p.get("pcr")),
    phytoGroups: parseGroups(p.get("pyg")),
    datao: (v => v != null && v !== "" && isFinite(+v) && +v >= 0 && +v < 1 ? Math.round(+v * 100) / 100 : null)(p.get("datao")),
  };
}

export function toUrl(s: Sel) {
  const p = new URLSearchParams();
  p.set("lens", s.lens);
  if (s.lens === "hex") p.set("res", String(s.res));
  if (s.lens === "contour") { if (s.interp !== DEFAULTS.interp) p.set("interp", s.interp); if (s.surface !== DEFAULTS.surface) p.set("surface", s.surface); if (s.grain !== DEFAULTS.grain) p.set("grain", s.grain); if (s.inputs != null) p.set("inputs", s.inputs ? "on" : "off"); if (!s.labels) p.set("labels", "off"); }
  if (s.realm === "env") p.set("var", s.var);
  else {
    p.set("taxon", s.taxon);
    if (s.stage) p.set("stage", s.stage);
    if (s.den) p.set("den", s.den);
    if (!s.zeros) p.set("zeros", "0");
  }
  // the added variable is its own parameter, beside either realm's pick (it sat between the realm's if and its else, so a
  // species with an added variable lost its taxon, stage, units and zeros from the link, and a variable gained a taxon)
  if (s.var2) p.set("var2", s.var2);
  if (s.var2 && s.color2 && s.lens === "hex") p.set("color", "var2");
  if (s.years[0] !== 1949 || s.years[1] !== YEAR_OPEN || s.months) p.set("years", fmtYears(s.years, s.months));
  if (s.q?.length && s.q.length < 4) p.set("q", s.q.join(","));
  if (s.yview && s.yview[1] > s.yview[0]) p.set("yview", `${+s.yview[0].toFixed(2)}-${+s.yview[1].toFixed(2)}`);
  if (s.depth[0] !== DEFAULTS.depth[0] || s.depth[1] !== DEFAULTS.depth[1]) p.set("depth", `${s.depth[0]}-${s.depth[1]}`);
  if (s.lens === "region") { p.set("layer", s.layer); if (s.region) p.set("region", s.region); }
  if (s.lens === "section") p.set("line", String(s.line));
  // the anomaly and its baseline: the lenses that draw one (an env section, Hexagons, Contours — ANOM_LENSES)
  // the depth × time card always draws the anomaly, so it carries the baseline whatever the lens (`show=depthtime&base=season`)
  const anomLens = s.realm === "env" && ANOM_LENSES.includes(s.lens) && s.anom;
  if (anomLens) p.set("anom", "1");
  if (s.realm === "env" && s.base !== "month" && (anomLens || !s.hide.includes("depthtime"))) p.set("base", s.base);
  if ((s.lens === "section" || s.lens === "cruise") && s.cruise) p.set("cruise", s.cruise);
  if (s.stat !== DEFAULTS.stat) p.set("stat", s.stat);
  if (!s.tour) p.set("tour", "off"); else if (s.tourOn) p.set("tour", "on");
  if (s.modal) p.set("modal", s.modal);
  if (s.release) p.set("release", s.release);
  if (s.station) p.set("station", s.station);
  const ds = datasetsParam(s); if (ds) p.set("datasets", ds);
  if (s.theme) p.set("theme", s.theme);
  const shown = DEFAULT_HIDE.filter((x) => !s.hide.includes(x)), hidden = s.hide.filter((x) => !DEFAULT_HIDE.includes(x));
  if (hidden.length) p.set("hide", hidden.join(","));
  // a `depth=` band alone already means "Depth open"; say `show=depth` only when the band is the default
  if (shown.length && !(shown.length === 1 && shown[0] === "depth" && p.has("depth"))) p.set("show", shown.join(","));
  if (s.max) p.set("max", s.max);
  if (s.map && !sameMap(s.map, MAP_HOME)) p.set("map", roundMap(s.map).join(","));
  if (s.bathy !== null) p.set("bathy", s.bathy.length ? s.bathy.join(",") : "off");
  if (s.bathyo != null) p.set("bathyo", s.bathyo.toFixed(2));
  if (!s.land) p.set("land", "off");
  if (!s.baseLabels) p.set("basemap", "nolabels");
  if (s.basemapo != null) p.set("basemapo", s.basemapo.toFixed(2));
  if (s.layers !== null) p.set("layers", s.layers.length ? fmtLayerStyles(s.layers) : "off");
  if (s.view3d) p.set("view", "3d");
  if (s.exag != null) p.set("exag", String(s.exag));
  if (s.view3d && s.cam) p.set("cam", roundCam(s.cam).join(","));
  if (s.strip) p.set("strip", s.strip);
  if (s.tbin !== "season") p.set("tbin", s.tbin);
  if (s.area) p.set("area", s.area);
  if (s.cruises?.length) p.set("cr", s.cruises.join(","));
  if (s.ramp) p.set("ramp", s.ramp);
  if (!s.data) p.set("data", "off");
  if (s.datao != null) p.set("datao", s.datao.toFixed(2));
  if (s.lines) p.set("lines", "on");
  if (s.obs) p.set("obs", s.obs === OBS_COLOR ? "on" : s.obs);
  if (s.effort) p.set("effort", "on");
  if (s.rescale) p.set("rescale", "on");
  if (s.phyto != null) {
    p.set("phyto", String(s.phyto));
    if (s.phytoRegions?.length) p.set("pr", s.phytoRegions.join(","));
    if (s.phytoCr?.length) p.set("pcr", s.phytoCr.join(","));
    if (s.phytoGroups?.length) p.set("pyg", s.phytoGroups.join(","));
  }
  // URLSearchParams escapes , and : (%2C %3A) though both are legal in a query string; a link people read and paste
  // keeps them raw — `cam=-121.2,32.6,7.2,40,-60`, `taxon=worms:217452` (Ben, 2026-09-10: "doesn't get so ugly")
  const url = `${location.pathname}?${p.toString().replace(/%2C/g, ",").replace(/%3A/g, ":")}`;
  if (url === location.pathname + location.search) return;
  if (historyMode(location.search, url.slice(url.indexOf("?"))) === "push") history.pushState(null, "", url); else history.replaceState(null, "", url);
}

// browser Back / Forward (review 2026-11-16): a change of WHAT is shown — the pick, the view, the years, seasons, area, cruises,
// depth band, the added variable, the hexagon size, the line, the layer — is a history entry, so Back undoes it; everything
// else (the map's pan and zoom, folds, the strip's zoom, the app's own defaults filled in after a load: stage, units, dataset,
// the cruise a view opens on) replaces the entry, so Back never lands on a half-loaded state that re-fills itself.
const NAV: [string, string][] = [["lens", "station"], ["taxon", DEFAULT_TAXON], ["var", ""], ["years", ""], ["q", ""], ["area", ""], ["cr", ""], ["depth", ""], ["var2", ""], ["res", ""], ["line", ""], ["layer", ""], ["datasets", ""], ["phyto", ""], ["pr", ""], ["pcr", ""], ["pyg", ""]];
// filled in by the app itself when absent (the dataset the pick opens on): only a change from one value to another is a step
const AUTO = new Set(["datasets"]);
export function historyMode(prev: string, next: string): "push" | "replace" {
  const a = new URLSearchParams(prev), b = new URLSearchParams(next);
  const val = (q: URLSearchParams, k: string, d: string) => (k === "taxon" && q.has("var") ? "" : q.get(k) ?? d);
  for (const [k, d] of NAV) {
    const x = val(a, k, d), y = val(b, k, d);
    if (x === y) continue;
    if (AUTO.has(k) && (!x || !y)) continue;
    return "push";
  }
  // the cruise a Cruise or Section view shows: picking another is a step, the app's first pick is not
  const ca = a.get("cruise"), cb = b.get("cruise");
  return ca && cb && ca !== cb ? "push" : "replace";
}

// the picker's rule-4 defaults, from picker.sql rows
export interface PickerRow {
  dataset_key: string; life_stage: string | null; effort_class: string; tow_type: string | null; units: string;
  n: number; n_10m2: number; n_1000m3: number; n_km2?: number; n_flagged: number; n_filled?: number;
}
export function defaultStage(rows: PickerRow[]): string | null {
  // the stage with the most rows carrying effort, tie -> most rows; eggs and larvae are never merged
  const by = new Map<string | null, { eff: number; n: number }>();
  for (const r of rows) {
    const k = r.life_stage;
    const cur = by.get(k) ?? { eff: 0, n: 0 };
    cur.n += r.n; cur.eff += Math.max(r.n_10m2, r.n_1000m3);
    by.set(k, cur);
  }
  let best: string | null = null, bs = { eff: -1, n: -1 };
  for (const [k, v] of by) if (v.eff > bs.eff || (v.eff === bs.eff && v.n > bs.n)) { best = k; bs = v; }
  return best;
}
export function defaultDen(rows: PickerRow[], stage: string | null): Den {
  // the denominator that covers the most datasets WITH effort for this taxon x stage — never largest-n
  const ds10 = new Set<string>(), ds1000 = new Set<string>(), dsKm2 = new Set<string>();
  const several = isMultiStage(rows);
  for (const r of rows) if (several ? stageMatches(r.life_stage, stage) : r.life_stage === stage) {
    if (r.n_10m2 > 0) ds10.add(r.dataset_key);
    if (r.n_1000m3 > 0) ds1000.add(r.dataset_key);
    if ((r.n_km2 ?? 0) > 0) dsKm2.add(r.dataset_key);
  }
  // seabirds and mammals (Farallon transects) show per km² surveyed: transects differ in length, so a raw count is not comparable (Betty 2026-12-01)
  if (ds10.size === 0 && ds1000.size === 0) return dsKm2.size > 0 ? "per_km2" : "raw";
  return ds1000.size > ds10.size ? "per_1000m3" : "per_10m2";
}
