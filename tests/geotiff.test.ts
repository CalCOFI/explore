// the contour surface as a Cloud Optimized GeoTIFF (src/geotiff.ts): what is read back is what the worker returned, bit
// for bit, on the grid it was computed on, in the order of parts the COG rules ask for
import { describe, expect, it } from "vitest";
import { inflateSync } from "node:zlib";
import { encodeGeotiff, geoTransform, halve, TILE } from "../src/geotiff";

/** a TIFF reader for exactly what the encoder writes */
function read(b: Uint8Array) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), size: Record<number, number> = { 2: 1, 3: 2, 4: 4, 12: 8 }, ifds: { at: number; tags: Map<number, any> }[] = [];
  expect([dv.getUint16(0, true), dv.getUint16(2, true)]).toEqual([0x4949, 42]);
  for (let at = dv.getUint32(4, true); at; ) {
    const n = dv.getUint16(at, true), tags = new Map<number, any>(); let last = 0;
    for (let i = 0; i < n; i++) {
      const p = at + 2 + 12 * i, tag = dv.getUint16(p, true), ty = dv.getUint16(p + 2, true), c = dv.getUint32(p + 4, true), q = c * size[ty] > 4 ? dv.getUint32(p + 8, true) : p + 8;
      expect(tag).toBeGreaterThan(last); last = tag; // TIFF 6.0: ascending
      tags.set(tag, ty === 2 ? new TextDecoder().decode(b.subarray(q, q + c - 1)) : Array.from({ length: c }, (_, k) => ty === 3 ? dv.getUint16(q + 2 * k, true) : ty === 4 ? dv.getUint32(q + 4 * k, true) : dv.getFloat64(q + 8 * k, true)));
    }
    ifds.push({ at, tags }); at = dv.getUint32(at + 2 + 12 * n, true);
  }
  const band = (l: number, k: number) => {
    const t = ifds[l].tags, nx = t.get(256)[0], ny = t.get(257)[0], nb = t.get(277)[0], out = new Float32Array(nx * ny), across = Math.ceil(nx / TILE);
    t.get(324).forEach((o: number, i: number) => {
      const raw = inflateSync(b.subarray(o, o + t.get(325)[i])), d = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), tx = (i % across) * TILE, ty = Math.floor(i / across) * TILE;
      for (let y = ty; y < Math.min(ny, ty + TILE); y++) for (let x = tx; x < Math.min(nx, tx + TILE); x++) out[y * nx + x] = d.getFloat32((((y - ty) * TILE + x - tx) * nb + k) * 4, true);
    });
    return { nx, ny, v: out };
  };
  return { ifds, band };
}
const grid = (nx: number, ny: number) => ({ lon0: -126, lon1: -126 + nx * 0.06, latS: 29, latN: 35, nx, ny, cellDeg: 0.06 });
const fill = (n: number, f: (i: number) => number) => Float32Array.from({ length: n }, (_, i) => (i % 7 === 3 ? NaN : f(i)));

describe("encodeGeotiff", () => {
  it("gives back every value and every blank, both bands, on a small grid with no overview", async () => {
    const g = grid(136, 108), v = fill(136 * 108, (i) => 18 + Math.sin(i) * 3.3), se = fill(136 * 108, (i) => i / 9999);
    const t = read(await encodeGeotiff(g, [{ name: "value", description: "a", unit: "°C", data: v }, { name: "se", description: "b", data: se }], { title: "t" }));
    expect(t.ifds.length).toBe(1);
    expect(t.band(0, 0).v).toEqual(v); expect(t.band(0, 1).v).toEqual(se);
  });
  it("tiles a grid larger than a tile, with overviews down to one tile and the parts in COG order", async () => {
    const nx = 700, ny = 300, v = fill(nx * ny, (i) => i * 0.25), t = read(await encodeGeotiff(grid(nx, ny), [{ name: "value", description: "a", data: v }], { title: "t" }));
    expect(t.ifds.map((d) => [d.tags.get(254)[0], d.tags.get(256)[0], d.tags.get(257)[0]])).toEqual([[0, 700, 300], [1, 350, 150], [1, 175, 75]]);
    expect(t.band(0, 0).v).toEqual(v); expect(t.band(1, 0).v).toEqual(halve(v, nx, ny).v);
    const first = t.ifds.map((d) => Math.min(...d.tags.get(324)));
    expect(Math.max(...t.ifds.map((d) => d.at))).toBeLessThan(Math.min(...first)); // headers, then pixels
    expect(first[2]).toBeLessThan(first[1]); expect(first[1]).toBeLessThan(first[0]); // smallest overview first
  });
  it("is placed on the grid calcofi4r::cc_interpolate_rast() uses: EPSG:3857, square cells, the north-west corner", async () => {
    const g = grid(136, 108), t = read(await encodeGeotiff(g, [{ name: "value", description: "a", data: new Float32Array(136 * 108) }], { title: "t" })).ifds[0].tags, gt = geoTransform(g);
    expect(gt.px).toBeCloseTo((0.06 * Math.PI / 180) * 6378137, 9); expect(gt.x0).toBeCloseTo(-14026255.8397, 3); expect(gt.y0).toBeCloseTo(4163881.1441, 3);
    expect(t.get(33550)).toEqual([gt.px, gt.px, 0]); expect(t.get(33922)).toEqual([0, 0, 0, gt.x0, gt.y0, 0]);
    expect(t.get(34735).slice(-1)).toEqual([3857]); expect(t.get(42113)).toBe("nan");
  });
  it("carries its description in plain ASCII, escaped twice as GDAL reads it", async () => {
    const x = read(await encodeGeotiff(grid(4, 4), [{ name: "value", description: "per 10 m²", unit: "°C", data: new Float32Array(16) }], { title: "0–10 m · a", tags: { URL: "https://x.test/?a=1&b=<2>" } })).ifds[0].tags;
    expect(x.get(270)).toBe("0-10 m | a"); expect(x.get(42112)).toContain("https://x.test/?a=1&amp;amp;b=&amp;lt;2&amp;gt;"); expect(x.get(42112)).toContain("per 10 m2");
    expect(x.get(42112)).toMatch(/^[\x20-\x7e\n]*$/);
  });
  it("refuses a band that is not the grid's size", async () => { await expect(encodeGeotiff(grid(4, 4), [{ name: "value", description: "", data: new Float32Array(15) }], { title: "t" })).rejects.toThrow("15 cells"); });
});
it("halve averages the cells that have a value and stays blank where none has", () => {
  const n = NaN; expect(Array.from(halve(Float32Array.from([1, 3, n, 5, n, n, n, n, 8]), 3, 3).v)).toEqual([3, n, n, 8]);
});
