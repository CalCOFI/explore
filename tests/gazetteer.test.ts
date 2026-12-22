// any layer of the Ocean Metrics gazetteer by its slug (D63): a `layers=` slug the registry lacks is looked up in the
// gazetteer's layers.json (read once, only then) and a vector row of it draws as an external PMTiles row; a derived row
// or an unknown slug draws nothing (D26) but is said; the gazetteer's own slugs for two layers explore already draws
// alias to explore's ids; an on-demand row degrades gracefully (hover names, no region statistics, a by-name palette).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createExpression } from "@maplibre/maplibre-gl-style-spec";

// basemap.ts registers the pmtiles protocol at import: the draw path is asserted on the style object, not on a map
vi.mock("maplibre-gl", () => ({ addProtocol: () => {} }));
vi.mock("pmtiles", () => ({ Protocol: class { tile() {} } }));

import fallback from "../src/spatial_layers.fallback";
import { GAZ_COLOR, GAZ_GROUP, asManifest, gazGeom, gazetteerBlock, gazetteerDef, gazetteerLookup, loadGazetteer, missingSlugs, notDrawnNote, resetGazetteerCache, withGazetteer, type GazetteerManifest, type GazetteerRow } from "../src/gazetteer";
import { areaLayerReason, boundaryTooltip, isAreaCandidate, layerLabel, mergeRegistry, resolveSlug } from "../src/spatial_registry";
import { PALETTES, boundaryColor, composeStyle, type BathyState, type SpatialLayerDef, type SpatialLayers } from "../src/basemap";
import { fromUrl, type LayerStyle } from "../src/state";

const BUNDLED = fallback as unknown as SpatialLayers;
const BASE = "https://example.test/_spatial/";
const GAZ = "https://storage.oceanmetrics.io/gazetteer/";

// a two-row excerpt of layers.json, written by hand (schema 1): one vector layer, one derived layer
const EEZ: GazetteerRow = {
  slug: "mr_eez", title: "Marine Regions Exclusive Economic Zones (200 NM)", collection: "mr_eez", kind: "vector",
  pmtiles: `${GAZ}mr_eez/places.pmtiles`, source_layer: "mr_eez", geom_type: "MultiPolygon", n: 285, version: "1.2.0",
  bbox: [-180, -85.5, 180, 87.0], attribution: "Flanders Marine Institute (2023). Maritime Boundaries Geodatabase, version 12. CC BY 4.0.",
  license: "CC-BY-4.0", status: null, status_history: null, status_label: null, created: "2026-12-20", updated: "2026-12-21T10:00:00Z",
  source_date: "2023-10-25", access: "public",
} as GazetteerRow;
const HIGH_SEAS: GazetteerRow = {
  slug: "fao_high_seas", title: "High Seas by FAO Major Fishing Area", collection: "fao_high_seas", kind: "derived",
  pmtiles: null, source_layer: null, geom_type: "MultiPolygon", n: 18, display: { via: "fao_major_areas", id_from: "fao_id" }, access: "public",
} as GazetteerRow;
const MANIFEST: GazetteerManifest = { layers: [EEZ, HIGH_SEAS] };

const st = (id: string, color: string | null = null): LayerStyle => ({ id, color, fillOpacity: null, lineWidth: null });
const bathy: BathyState = { parts: [], opacity: null, land: false, baseLabels: true, baseLabelOpacity: null };
const baseStyle = () => ({ version: 8, sources: {}, layers: [{ id: "background", type: "background" }, { id: "water", type: "fill", source: "x" }] });
const draw = (defs: SpatialLayerDef[], styles: LayerStyle[], theme: "dark" | "light" = "light") => composeStyle(baseStyle(), theme, { ...bathy, parts: ["relief"] }, true,
  { base: BASE, defs, styles, regionOutline: null });

afterEach(() => { vi.unstubAllGlobals(); resetGazetteerCache(); });

describe("gazetteerDef — a layers.json row as a registry row", () => {
  it("a vector row: an external PMTiles row in the neutral default, drawn only (no names, no memberships)", () => {
    expect(gazetteerDef(EEZ)).toEqual({
      id: "mr_eez", group: GAZ_GROUP, name: "Marine Regions Exclusive Economic Zones (200 NM)", source: "mr_eez", geom: "polygon",
      role: "boundary", source_type: "pmtiles", source_url: `${GAZ}mr_eez/places.pmtiles`, source_layer: "mr_eez",
      popup_fields: ["status", "status_date"], filter: null, line_color: "#90a4ae", fill_color: "#90a4ae", line_width: 1,
      fill_opacity: 0.15, default_visible: false, name_field: "name",
      description: "Marine Regions Exclusive Economic Zones (200 NM), from the Ocean Metrics gazetteer (v1.2.0): drawn on the map only; CalCOFI's region statistics cover the release's own layers",
      attribution: "Flanders Marine Institute (2023). Maritime Boundaries Geodatabase, version 12. CC BY 4.0.",
      n_features: 285, bbox: [-180, -85.5, 180, 87.0], names: null, n_memberships: 0,
      status: null, status_history: null, status_label: null, created: "2026-12-20", updated: "2026-12-21T10:00:00Z",
      source_date: "2023-10-25", gazetteer_version: "1.2.0", region_status: null, on_demand: true,
    });
  });
  it("a derived row (no PMTiles of its own) gives null, and says why", () => {
    expect(gazetteerDef(HIGH_SEAS)).toBeNull();
    expect(gazetteerBlock(HIGH_SEAS)).toBe("a derived gazetteer layer, with no map tiles of its own");
  });
  it("a raster row, a row that is not public, a row without https PMTiles: null, each with its reason", () => {
    expect(gazetteerDef({ ...EEZ, kind: "raster", pmtiles: null })).toBeNull();
    expect(gazetteerBlock({ ...EEZ, kind: "raster", pmtiles: null })).toBe("a raster gazetteer layer, which this map does not draw");
    expect(gazetteerDef({ ...EEZ, access: "internal" })).toBeNull();
    expect(gazetteerBlock({ ...EEZ, access: "internal" })).toBe("not a public gazetteer layer");
    expect(gazetteerDef({ ...EEZ, pmtiles: "http://storage.oceanmetrics.io/gazetteer/mr_eez/places.pmtiles" })).toBeNull();
    expect(gazetteerBlock({ ...EEZ, pmtiles: null })).toBe("no map tiles in the gazetteer");
  });
  it("source_layer falls back to the slug, name to the slug, bbox to null when it is not four numbers; access may be absent", () => {
    const d = gazetteerDef({ slug: "x_y", kind: "vector", pmtiles: `${GAZ}x_y/places.pmtiles`, bbox: [1, 2] })!;
    expect(d).toMatchObject({ id: "x_y", name: "x_y", source_layer: "x_y", bbox: null, n_features: 0, gazetteer_version: null });
    expect(d.description).toBe("x_y, from the Ocean Metrics gazetteer: drawn on the map only; CalCOFI's region statistics cover the release's own layers");
  });
  it("the status passes through, so the layer's label carries it like the bundled gazetteer rows", () => {
    const d = gazetteerDef({ ...EEZ, slug: "p11", title: "BOEM 11th Program areas", status: { value: "draft_proposed", date: "2025-11-20" }, status_label: "draft proposed 2025-11-20" })!;
    expect(layerLabel(d)).toBe("BOEM 11th Program areas (draft proposed 2025-11-20)");
  });
  it("the attribution is escaped: MapLibre's attribution control writes HTML", () => {
    expect(gazetteerDef({ ...EEZ, attribution: `<a href="x">NOAA</a> & BOEM` })!.attribution).toBe("&lt;a href=&quot;x&quot;&gt;NOAA&lt;/a&gt; &amp; BOEM");
    expect(gazetteerDef({ ...EEZ, attribution: null })!.attribution).toBe("Ocean Metrics gazetteer");
  });
  it("gazGeom: polygons, lines, points; a Mixed layer (undersea features) or none draws as areas", () => {
    expect(["MultiPolygon", "Polygon", "MultiLineString", "LineString", "Point", "MultiPoint", "Mixed", null].map(gazGeom))
      .toEqual(["polygon", "polygon", "line", "line", "point", "point", "polygon", "polygon"]);
  });
});

describe("missingSlugs — what the registry cannot draw, after the aliases", () => {
  it("only the slugs no row resolves: not data, not a known or aliased slug, each once", () => {
    const ls = ["data", "boem_ocs_planning", "mr_eez", "noaa_aoa_socal", "noaa_sanctuaries", "boem_wind_leases", "fao_high_seas", "mr_eez"].map((id) => st(id));
    expect(missingSlugs(ls, BUNDLED.layers)).toEqual(["mr_eez", "fao_high_seas"]);
  });
  it("no layers= (the defaults) or layers=off: nothing to look up", () => {
    expect(missingSlugs(null, BUNDLED.layers)).toEqual([]);
    expect(missingSlugs([], BUNDLED.layers)).toEqual([]);
  });
  it("once the row is appended the slug is no longer missing (the lookup does not repeat)", () => {
    const reg = withGazetteer(BUNDLED, [gazetteerDef(EEZ)!]);
    expect(missingSlugs([st("mr_eez")], reg.layers)).toEqual([]);
  });
});

describe("gazetteerLookup and the note — D26 kept, but said", () => {
  it("the vector row draws; the derived row and an unknown slug are not drawn, each with its reason", () => {
    const { defs, notDrawn } = gazetteerLookup(MANIFEST, ["mr_eez", "fao_high_seas", "no_such_layer"]);
    expect(defs.map((d) => d.id)).toEqual(["mr_eez"]);
    expect(notDrawn).toEqual([
      { slug: "fao_high_seas", why: "a derived gazetteer layer, with no map tiles of its own" },
      { slug: "no_such_layer", why: "not a layer of this release or of the Ocean Metrics gazetteer" }]);
  });
  it("a gazetteer that could not be reached: every slug says so", () => {
    expect(gazetteerLookup(null, ["mr_eez"])).toEqual({ defs: [], notDrawn: [{ slug: "mr_eez", why: "the Ocean Metrics gazetteer could not be reached" }] });
  });
  it("notDrawnNote: one line, the slug and its reason; nothing for nothing", () => {
    expect(notDrawnNote([{ slug: "fao_high_seas", why: "a derived gazetteer layer, with no map tiles of its own" }]))
      .toBe("Layer not drawn: fao_high_seas (a derived gazetteer layer, with no map tiles of its own)");
    expect(notDrawnNote([{ slug: "a", why: "x" }, { slug: "b", why: "y" }])).toBe("Layers not drawn: a (x); b (y)");
    expect(notDrawnNote([])).toBe("");
  });
  it("the note reads as a note, not as an error or a load (App.tsx's toast rules: /^error|failed/ and a trailing …)", () => {
    const n = notDrawnNote(gazetteerLookup(null, ["mr_eez"]).notDrawn);
    expect(/^error\b|\bfailed\b/i.test(n)).toBe(false);
    expect(n.endsWith("…")).toBe(false);
  });
});

describe("withGazetteer — the on-demand rows appended to the registry", () => {
  it("appends a row the registry lacks; the same object when there is nothing to add", () => {
    const d = gazetteerDef(EEZ)!;
    const reg = withGazetteer(BUNDLED, [d]);
    expect(reg.layers.at(-1)).toBe(d);
    expect(reg.layers.length).toBe(BUNDLED.layers.length + 1);
    expect(withGazetteer(BUNDLED, [])).toBe(BUNDLED);
  });
  it("a row the registry already has keeps the registry's (the release owns its layers): boem_ocs_planning", () => {
    const own = resolveSlug(BUNDLED.layers, "boem_ocs_planning")!;
    const gaz = gazetteerDef({ ...EEZ, slug: "boem_ocs_planning", pmtiles: `${GAZ}boem_ocs_planning/places.pmtiles` })!;
    expect(withGazetteer(BUNDLED, [gaz])).toBe(BUNDLED);
    expect(resolveSlug(withGazetteer(BUNDLED, [gaz]).layers, "boem_ocs_planning")).toBe(own);
  });
  it("a title another row already uses is marked (gazetteer), so names stay unique", () => {
    const d = gazetteerDef({ ...EEZ, slug: "dup", title: "National Marine Sanctuaries" })!;
    expect(withGazetteer(BUNDLED, [d]).layers.at(-1)!.name).toBe("National Marine Sanctuaries (gazetteer)");
  });
});

describe("the draw path — an on-demand row draws from its own archive", () => {
  const reg = withGazetteer(BUNDLED, [gazetteerDef(EEZ)!]);
  it("?layers=mr_eez: its own vector source at the manifest's URL, fill + line on source-layer mr_eez, neutral colour, 0.15 fill", () => {
    const s = draw(reg.layers, [st("mr_eez")]);
    expect(s.sources["sp-mr_eez"]).toEqual({ type: "vector", url: `pmtiles://${GAZ}mr_eez/places.pmtiles`, attribution: EEZ.attribution });
    const ls = s.layers.filter((l: any) => l.source === "sp-mr_eez");
    expect(ls.map((l: any) => l.id)).toEqual(["sp-mr_eez-fill", "sp-mr_eez-line"]);
    expect(ls.every((l: any) => l["source-layer"] === "mr_eez")).toBe(true);
    expect(ls[0].paint).toEqual({ "fill-color": GAZ_COLOR, "fill-opacity": 0.15 });
    expect(ls[1].paint).toEqual({ "line-color": GAZ_COLOR, "line-width": 1 });
  });
  it("the URL's own colour and opacity still apply (`mr_eez:ff0000:0.4`)", () => {
    const s = draw(reg.layers, [{ id: "mr_eez", color: "ff0000", fillOpacity: 0.4, lineWidth: 2 }]);
    expect(s.layers.find((l: any) => l.id === "sp-mr_eez-fill").paint).toEqual({ "fill-color": "#ff0000", "fill-opacity": 0.4 });
  });
  it("a line layer draws a line only; a point layer circles", () => {
    const lines = gazetteerDef({ ...EEZ, slug: "lim", geom_type: "MultiLineString", pmtiles: `${GAZ}lim/places.pmtiles` })!;
    const pts = gazetteerDef({ ...EEZ, slug: "sta", geom_type: "Point", pmtiles: `${GAZ}sta/places.pmtiles` })!;
    const s = draw([...BUNDLED.layers, lines, pts], [st("lim"), st("sta")]);
    expect(s.layers.filter((l: any) => /^sp-(lim|sta)-/.test(l.id)).map((l: any) => `${l.id}:${l.type}`).sort()).toEqual(["sp-lim-line:line", "sp-sta-circle:circle"]);
  });
  it("boem_ocs_planning (it already drew) draws exactly as before: the bundled row, its archive, its colour", () => {
    const before = draw(BUNDLED.layers, [st("boem_ocs_planning")]);
    const after = draw(withGazetteer(BUNDLED, [gazetteerDef(EEZ)!]).layers, [st("boem_ocs_planning")]);
    expect(after).toEqual(before);
    expect(after.sources["sp-boem_ocs_planning"].url).toBe(`pmtiles://${GAZ}boem_ocs_planning/places.pmtiles`);
    expect(after.layers.find((l: any) => l.id === "sp-boem_ocs_planning-fill").paint["fill-color"]).toBe("#80cbc4");
  });
  it("a slug neither knows still draws nothing (D26); the known one beside it still draws", () => {
    const s = draw(reg.layers, [st("fao_high_seas"), st("mr_eez")]);
    expect(Object.keys(s.sources).filter((k) => k.startsWith("sp-"))).toEqual(["sp-mr_eez"]);
  });
});

describe("the gazetteer's slugs for layers explore already draws (aliases)", () => {
  it("?layers=noaa_sanctuaries:ff0000,boem_wind_leases reads as explore's rows, which draw the same archives", () => {
    vi.stubGlobal("location", { search: "?layers=noaa_sanctuaries:ff0000,boem_wind_leases,data", pathname: "/explore/" });
    const sel = fromUrl();
    expect(sel.layers).toEqual([st("noaa_onms_sanctuaries", "ff0000"), st("boem_wind_planning"), st("data")]);
    const s = draw(BUNDLED.layers, sel.layers!);
    expect(s.sources["sp-noaa_onms_sanctuaries"].url).toBe(`pmtiles://${GAZ}noaa_sanctuaries/places.pmtiles`);
    expect(s.sources["sp-boem_wind_planning"].url).toBe(`pmtiles://${GAZ}boem_wind_leases/places.pmtiles`);
    expect(s.layers.find((l: any) => l.id === "sp-noaa_onms_sanctuaries-fill")["source-layer"]).toBe("noaa_sanctuaries");
    expect(missingSlugs(sel.layers, BUNDLED.layers)).toEqual([]); // no gazetteer read for them
  });
  it("explore's own slugs are unchanged, and a release's rows stay (it lists no row under the gazetteer slugs)", () => {
    vi.stubGlobal("location", { search: "?layers=noaa_onms_sanctuaries,boem_wind_planning", pathname: "/explore/" });
    expect(fromUrl().layers!.map((l) => l.id)).toEqual(["noaa_onms_sanctuaries", "boem_wind_planning"]);
    const sidecar: SpatialLayers = { version: "v2026.12.19", pmtiles_base: BASE, built: null,
      layers: BUNDLED.layers.filter((d) => ["noaa_onms_sanctuaries", "boem_wind_planning"].includes(d.id)) };
    expect(mergeRegistry(sidecar, BUNDLED).layers.filter((d) => /sanctuar|wind_planning$/.test(d.id)).map((d) => d.id)).toEqual(["noaa_onms_sanctuaries", "boem_wind_planning"]);
  });
  it("both spellings in one link draw the layer once", () => {
    vi.stubGlobal("location", { search: "?layers=noaa_onms_sanctuaries,noaa_sanctuaries", pathname: "/explore/" });
    expect(fromUrl().layers!.map((l) => l.id)).toEqual(["noaa_onms_sanctuaries"]);
  });
});

describe("an on-demand row degrades gracefully", () => {
  const d = gazetteerDef(EEZ)!;
  it("the hover names the feature (every gazetteer archive carries `name`) and its status when it has one", () => {
    expect(boundaryTooltip({ name: "United States Exclusive Economic Zone", place_id: "MRGID:8456", status: "current", status_date: "2023-10-25" }, d))
      .toBe("United States Exclusive Economic Zone · Marine Regions Exclusive Economic Zones (200 NM)\nStatus: current\nStatus date: 2023-10-25");
    expect(boundaryTooltip({ name: "Point Lobos SMR", designation: "State Marine Reserve" }, d)).toBe("Point Lobos SMR · Marine Regions Exclusive Economic Zones (200 NM)");
  });
  it("the Area filter lists it, greyed with the reason: region statistics cover this release's own layers", () => {
    expect(isAreaCandidate(d)).toBe(true);
    expect(areaLayerReason(d, false)).toBe("map only: region statistics cover this release's own layers");
    expect(areaLayerReason({ geom: "polygon" }, false)).toBe("not in this release's sample index"); // a release row as before
  });
});

describe("the by-name palette without a name list (an on-demand row): a colour per name, evaluated by MapLibre's style-spec", () => {
  const colourOf = (def: SpatialLayerDef, props: Record<string, unknown>) => {
    const e = createExpression(boundaryColor(def, st(def.id, "pal1"), "light"), null);
    if (e.result !== "success") throw new Error(JSON.stringify(e.value));
    return e.value.evaluate({ zoom: 6 } as any, { type: 3, properties: props, geometry: [] } as any);
  };
  const pal = PALETTES.pal1.light;
  const d = gazetteerDef(EEZ)!;
  it("a feature with a numeric id keeps its colour by id, as before", () => {
    expect(colourOf(d, { id: 3, name: "x" })).toBe(pal[3]);
  });
  it("a gazetteer feature (a name, no id) gets a palette colour, the same one every time", () => {
    const a = colourOf(d, { name: "Monterey Bay National Marine Sanctuary" });
    expect(pal).toContain(a);
    expect(colourOf(d, { name: "Monterey Bay National Marine Sanctuary" })).toBe(a);
  });
  it("neighbouring names are told apart: the seven sanctuary units take at least four colours", () => {
    const names = ["Channel Islands National Marine Sanctuary - Northern Section", "Channel Islands National Marine Sanctuary - Santa Barbara Section",
      "Chumash Heritage National Marine Sanctuary", "Cordell Bank National Marine Sanctuary", "Greater Farallones National Marine Sanctuary",
      "Monterey Bay National Marine Sanctuary", "Olympic Coast National Marine Sanctuary"];
    const cs = names.map((n) => colourOf(d, { name: n }));
    expect(cs.every((c) => pal.includes(c))).toBe(true);
    expect(new Set(cs).size).toBeGreaterThanOrEqual(4);
  });
  it("a feature with neither a name nor an id still gets a palette colour (no evaluation error)", () => {
    expect(pal).toContain(colourOf(d, {}));
  });
});

describe("loadGazetteer — layers.json read once per page, and only when asked", () => {
  const ok = (body: unknown) => vi.fn(async () => ({ ok: true, status: 200, json: async () => body }) as unknown as Response);
  it("two lookups share one request", async () => {
    const get = ok(MANIFEST);
    const [a, b] = await Promise.all([loadGazetteer("https://g.test/layers.json", get), loadGazetteer("https://g.test/layers.json", get)]);
    expect(get).toHaveBeenCalledTimes(1);
    expect(a!.layers.map((r) => r.slug)).toEqual(["mr_eez", "fao_high_seas"]);
    expect(b).toBe(a);
    await loadGazetteer("https://g.test/layers.json", get);
    expect(get).toHaveBeenCalledTimes(1);
  });
  it("a failure resolves null and is forgotten, so a later lookup tries again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const bad = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }) as unknown as Response);
    expect(await loadGazetteer("https://g.test/layers.json", bad)).toBeNull();
    const get = ok(MANIFEST);
    expect((await loadGazetteer("https://g.test/layers.json", get))!.layers).toHaveLength(2);
    expect(get).toHaveBeenCalledTimes(1);
  });
  it("a body that is not the manifest is null; rows without a slug are dropped", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await loadGazetteer("https://g.test/layers.json", ok({ type: "FeatureCollection" }))).toBeNull();
    expect(asManifest({ layers: [EEZ, { title: "no slug" }, null] })!.layers.map((r) => r.slug)).toEqual(["mr_eez"]);
  });
});
