// any layer of the Ocean Metrics gazetteer by its slug (D63, 2026-12-22, in the plan 2026-10-14 "Explorer layers all from
// the gazetteer"; README § The layers registry): the places site offers "Use in CalCOFI explore"
// (`?layers=<slug>`) for every vector layer, but the registry here is the release's sidecar merged with the bundled
// snapshot, which hold a few gazetteer rows only. A `layers=` slug that registry lacks (after SLUG_ALIAS) is looked up in
// the gazetteer's own manifest, `layers.json`, read once and only then; a vector row of it becomes an external PMTiles row
// (`isExternalPmtiles`) and draws. A slug neither knows still draws nothing (D26), and the reader is told why.
// Pure rules (tests/gazetteer.test.ts) plus the one cached fetch; App.tsx wires them.
import type { LayerStatus, SpatialLayerDef, SpatialLayers } from "./basemap";
import type { LayerStyle } from "./state";
import { resolveSlug } from "./spatial_registry";

export const GAZETTEER_LAYERS_URL: string = import.meta.env.VITE_GAZETTEER_LAYERS_URL ?? "https://storage.oceanmetrics.io/gazetteer/index/layers.json";

/** one row of the gazetteer's `layers.json` (schema 1): the fields read here; every other field is ignored */
export interface GazetteerRow {
  slug: string; title?: string | null; kind?: string | null;          // kind: vector | derived | raster
  pmtiles?: string | null; source_layer?: string | null; geom_type?: string | null; n?: number | null;
  bbox?: number[] | null; attribution?: string | null; access?: string | null; version?: string | null;
  status?: LayerStatus | null; status_history?: LayerStatus[] | null; status_label?: string | null;
  created?: string | null; updated?: string | null; source_date?: string | null;
}
export interface GazetteerManifest { layers: GazetteerRow[] }

/** the group the Layers card lists an on-demand row under */
export const GAZ_GROUP = "Ocean Metrics gazetteer";
/** one neutral colour for every on-demand row (fill and line, as boundaryColor draws them): Material blue grey 300.
 *  Chosen by eye on the four seas a boundary lies on (2026-12-22, `?layers=mr_eez:<hex>`): the GEBCO sea floor (the
 *  default) and CARTO's own sea (`bathy=off`), light and dark. Blue grey 500 vanished on the sea floor's blues; grey and
 *  blue grey 200 vanished on the light CARTO sea; this one reads on all four */
export const GAZ_COLOR = "#90a4ae";
/** the fill and line of most boundary rows of the registry (boem_ocs_planning, ca_swqpa, meow_ecoregions) */
export const GAZ_FILL_OPACITY = 0.15;
export const GAZ_LINE_WIDTH = 1;

/** the registry's geom from the manifest's `geom_type`; a Mixed layer (the undersea features) draws as areas + outlines */
export function gazGeom(t: string | null | undefined): SpatialLayerDef["geom"] {
  if (/LineString/i.test(t ?? "")) return "line";
  if (/Point/i.test(t ?? "")) return "point";
  return "polygon";
}

/** the attribution goes to MapLibre's control, which writes HTML: the manifest's text is escaped, never trusted as markup */
const escapeHtml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** why a manifest row cannot be drawn here, or null when it can: a vector row with a public https PMTiles archive */
export function gazetteerBlock(r: GazetteerRow): string | null {
  if (r.kind === "derived") return "a derived gazetteer layer, with no map tiles of its own";
  if (r.kind === "raster") return "a raster gazetteer layer, which this map does not draw";
  if (r.access != null && r.access !== "public") return "not a public gazetteer layer";
  if (!r.pmtiles || !/^https:\/\//.test(r.pmtiles)) return "no map tiles in the gazetteer";
  if (r.kind != null && r.kind !== "vector") return `a ${r.kind} gazetteer layer, which this map does not draw`;
  return null;
}

/** a manifest row as a registry row: an external PMTiles row (its own `source_url` and `source_layer`), styled in the
 *  neutral default, drawn only. It has no CalCOFI region statistics (`names` null, `n_memberships` 0): those are
 *  computed by the release for its own layers. null when the row cannot be drawn (gazetteerBlock) */
export function gazetteerDef(r: GazetteerRow): SpatialLayerDef | null {
  if (!r?.slug || gazetteerBlock(r)) return null;
  const name = r.title || r.slug;
  return {
    id: r.slug, group: GAZ_GROUP, name, source: r.slug, geom: gazGeom(r.geom_type), role: "boundary",
    source_type: "pmtiles", source_url: r.pmtiles!, source_layer: r.source_layer || r.slug,
    popup_fields: ["status", "status_date"],          // skipped on hover when a feature lacks them (boundaryTooltip)
    filter: null, line_color: GAZ_COLOR, fill_color: GAZ_COLOR, line_width: GAZ_LINE_WIDTH, fill_opacity: GAZ_FILL_OPACITY,
    default_visible: false, name_field: "name",
    description: `${name}, from the Ocean Metrics gazetteer${r.version ? ` (v${r.version})` : ""}: drawn on the map only; CalCOFI's region statistics cover the release's own layers`,
    attribution: escapeHtml(r.attribution || "Ocean Metrics gazetteer"),
    n_features: r.n ?? 0, bbox: Array.isArray(r.bbox) && r.bbox.length === 4 ? r.bbox : null, names: null, n_memberships: 0,
    status: r.status ?? null, status_history: r.status_history ?? null, status_label: r.status_label ?? null,
    created: r.created ?? null, updated: r.updated ?? null, source_date: r.source_date ?? null, gazetteer_version: r.version ?? null,
    region_status: null, on_demand: true,
  };
}

/** the `layers=` entries the registry cannot draw (not `data`; a retired slug resolves first): what to look up */
export function missingSlugs(styles: LayerStyle[] | null, defs: SpatialLayerDef[]): string[] {
  return [...new Set((styles ?? []).map((s) => s.id).filter((id) => id !== "data" && !resolveSlug(defs, id)))];
}

/** the slugs looked up: the rows that draw, and each one that does not with its reason. A null manifest is a
 *  gazetteer that could not be reached */
export function gazetteerLookup(m: GazetteerManifest | null, slugs: string[]): { defs: SpatialLayerDef[]; notDrawn: { slug: string; why: string }[] } {
  const bySlug = new Map((m?.layers ?? []).map((r) => [r.slug, r]));
  const defs: SpatialLayerDef[] = [], notDrawn: { slug: string; why: string }[] = [];
  for (const slug of slugs) {
    const r = bySlug.get(slug);
    const d = r ? gazetteerDef(r) : null;
    if (d) defs.push(d);
    else notDrawn.push({ slug, why: !m ? "the Ocean Metrics gazetteer could not be reached" : r ? gazetteerBlock(r)! : "not a layer of this release or of the Ocean Metrics gazetteer" });
  }
  return { defs, notDrawn };
}

/** the one short note for what a link asked for and the map does not draw (D26 kept, but said) */
export function notDrawnNote(nd: { slug: string; why: string }[]): string {
  if (!nd.length) return "";
  return `${nd.length === 1 ? "Layer" : "Layers"} not drawn: ${nd.map((x) => `${x.slug} (${x.why})`).join("; ")}`;
}

/** the registry with the on-demand rows appended: a row the registry already has keeps the registry's (the release
 *  owns its layers), and a title another row already uses is marked "(gazetteer)" so names stay unique (the Area
 *  filter and the region lists key on names). The same object when nothing is added */
export function withGazetteer(reg: SpatialLayers, extra: SpatialLayerDef[]): SpatialLayers {
  const ids = new Set(reg.layers.map((d) => d.id)), names = new Set(reg.layers.map((d) => d.name));
  const add = extra.filter((d) => !ids.has(d.id)).map((d) => (names.has(d.name) ? { ...d, name: `${d.name} (gazetteer)` } : d));
  return add.length ? { ...reg, layers: [...reg.layers, ...add] } : reg;
}

/** a parsed body that looks like the manifest (an object with a `layers` array), else null */
export const asManifest = (j: unknown): GazetteerManifest | null =>
  j && typeof j === "object" && Array.isArray((j as any).layers) ? { layers: (j as any).layers.filter((r: any) => r && typeof r.slug === "string") } : null;

// the manifest is read at most once per page: the first slug the registry lacks asks for it, later ones share the
// answer. A failure resolves null (the slugs are then "could not be reached") and is forgotten, so a later lookup retries
let cached: Promise<GazetteerManifest | null> | null = null;
export function loadGazetteer(url: string = GAZETTEER_LAYERS_URL, get: typeof fetch = fetch): Promise<GazetteerManifest | null> {
  cached ??= get(url).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((j) => {
    const m = asManifest(j);
    if (!m) throw new Error("not a gazetteer manifest");
    return m;
  }).catch((e) => { console.warn(`gazetteer layers.json: ${e}`); cached = null; return null; });
  return cached;
}
/** tests only: forget the cached manifest */
export const resetGazetteerCache = () => { cached = null; };
