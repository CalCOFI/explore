// the four pooled regions on the app's map (phyto.ts has the rules): drawn like the app's own "Regions from" pick — a
// chosen region filled yellow, one left out edged faintly — with its name on it. A click puts a region in or out.
import { GeoJsonLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import type { Layer } from "@deck.gl/core";
import { REGIONS, stationsOf, stationWords, type Region } from "./phyto";
import { REGION_RINGS } from "./phytoregions";

export const PHYTO_LAYER = "phyto-regions";
export const PHYTO_BBOX: [number, number, number, number] = (() => {
  const pts = REGIONS.flatMap((r) => REGION_RINGS[r][0]), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
})();
const centre = (r: string): [number, number] => {
  const ring = REGION_RINGS[r][0].slice(0, -1);
  return [ring.reduce((a, q) => a + q[0], 0) / ring.length, ring.reduce((a, q) => a + q[1], 0) / ring.length];
};

// where a line and station fall (the CalCOFI projection, `+proj=calcofi`). Worked out, not looked up on the app's grid:
// six of the pooled stations (83.41, 83.51, 90.37, 77.51, 80.51, 90.53) have no cell of their own there
const ROT = Math.PI / 6, ECC = 0.0818191908426215;
const merc = (lat: number) => { const p = (lat * Math.PI) / 180, s = ECC * Math.sin(p); return (Math.log(Math.tan(Math.PI / 4 + p / 2) * ((1 - s) / (1 + s)) ** (ECC / 2)) * 180) / Math.PI; };
export function stationLonLat(line: number, station: number): [number, number] {
  const base = 34.15 - 0.2 * (line - 80) * Math.cos(ROT), lat = base - ((station - 60) * Math.sin(ROT)) / 15;
  return [-(121.15 - (merc(34.15) - merc(base)) * Math.tan(ROT) + (merc(base) - merc(lat)) / Math.tan(ROT)), lat];
}
export interface PooledStation { r: string; position: [number, number] }
export const pooledStations = (regions: Region[]): PooledStation[] => regions.flatMap((x) => stationsOf(x.stations).map((q) => ({ r: x.key, position: stationLonLat(q.line, q.station) })));

export function phytoLayers(on: string[], dark: boolean, stations: PooledStation[] = []): Layer[] {
  const edge: [number, number, number, number] = dark ? [235, 242, 250, 220] : [25, 50, 85, 200];
  const faint: [number, number, number, number] = dark ? [255, 255, 255, 28] : [25, 50, 85, 22];
  const features = REGIONS.map((r) => ({ type: "Feature" as const, properties: { r, on: on.includes(r) }, geometry: { type: "Polygon" as const, coordinates: REGION_RINGS[r] } }));
  return [
    new GeoJsonLayer({
      id: PHYTO_LAYER, data: { type: "FeatureCollection", features } as any, filled: true, stroked: true, pickable: true,
      getFillColor: (f: any) => (f.properties.on ? [255, 214, 10, 90] : faint),
      getLineColor: (f: any) => (f.properties.on ? [214, 158, 0, 255] : edge),
      getLineWidth: 1.5, lineWidthUnits: "pixels", autoHighlight: true, highlightColor: [255, 214, 10, 80],
      updateTriggers: { getFillColor: [on.join(), dark], getLineColor: [on.join(), dark] },
    }),
    new ScatterplotLayer({
      id: "phyto-stations", data: stations, getPosition: (d: any) => d.position, radiusUnits: "pixels", getRadius: 4, stroked: true, lineWidthUnits: "pixels", getLineWidth: 1.5,
      getFillColor: (d: any) => (on.includes(d.r) ? [255, 255, 255, 255] : [255, 255, 255, 110]),
      getLineColor: (d: any) => (on.includes(d.r) ? [20, 20, 30, 230] : [20, 20, 30, 120]),
      updateTriggers: { getFillColor: [on.join()], getLineColor: [on.join()] }, pickable: false,
    }),
    new TextLayer({
      id: "phyto-labels", data: REGIONS.map((r) => ({ r, position: centre(r) })), getPosition: (d: any) => d.position, getText: (d: any) => d.r,
      getSize: 14, getColor: [255, 255, 255, 245], fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif", fontWeight: 700,
      fontSettings: { sdf: true, fontSize: 48, buffer: 6, radius: 8 }, outlineWidth: 3, outlineColor: [20, 20, 30, 230],
      getTextAnchor: "middle", getAlignmentBaseline: "center", billboard: true, pickable: false,
    }),
  ];
}

const esc = (v: string) => v.replace(/[&<>]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"));
/** the hover card for a region: its name and the stations pooled in it */
export function phytoTip(r: string, regions: Region[], on: boolean): string {
  const x = regions.find((q) => q.key === r);
  return [`<b>${esc(r)}</b>${x?.description && x.description !== r ? ` · ${esc(x.description)}` : ""}`, x?.stations ? ["Stations pooled", ...stationWords(x.stations).map(esc)].join("<br>") : "", `Click to ${on ? "leave out" : "include"}`].filter(Boolean).join("<br>");
}
