// the Contour lens's surface as a file: a Cloud Optimized GeoTIFF of the numbers contour.worker.ts returned, written in
// the browser with no library. Bands are 32-bit floats, exactly the worker's (never the map's colours, its land clip or its
// edge fade), so the file is what calcofi4r::cc_interpolate_rast() and calcofi4py.interpolate() are compared with
// (workflows/verify_contour-parity.qmd). EPSG:3857, because the grid's rows are regular in Mercator y.
// Layout, per the COG rules GDAL's validator checks: internal tiles; halved overviews until the smallest fits one tile;
// every header before any pixel; the overviews' pixels before the full image's.
import type { SurfaceGrid } from "./contour";

export interface Band { name: string; description: string; unit?: string; data: Float32Array }
export interface TiffMeta { title: string; software?: string; date?: Date; tags?: Record<string, string> }
export const TILE = 256;
const R = Math.PI / 180, RM = 6378137;
const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * R) / 2));

/** pixel size and top-left corner in EPSG:3857 metres */
export function geoTransform(g: SurfaceGrid): { px: number; x0: number; y0: number } {
  return { px: g.cellDeg * R * RM, x0: g.lon0 * R * RM, y0: merc(g.latN) * RM };
}
/** half the size, each cell the mean of the (up to four) cells that have a value; blank only where all are */
export function halve(v: Float32Array, nx: number, ny: number): { v: Float32Array; nx: number; ny: number } {
  const w = Math.ceil(nx / 2), h = Math.ceil(ny / 2), out = new Float32Array(w * h).fill(NaN);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let s = 0, n = 0;
    for (let b = 2 * j; b < Math.min(ny, 2 * j + 2); b++) for (let a = 2 * i; a < Math.min(nx, 2 * i + 2); a++) { const x = v[b * nx + a]; if (Number.isFinite(x)) { s += x; n++; } }
    if (n) out[j * w + i] = s / n;
  }
  return { v: out, nx: w, ny: h };
}
async function deflate(b: Uint8Array): Promise<Uint8Array> { // zlib-wrapped, TIFF compression 8
  const s = new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// twice, as GDAL's own GeoTIFF writer does: its reader undoes both, and with one it cut a URL at the first "&"
const xml = (s: string) => esc(esc(s));
// a TIFF ASCII field is 7-bit; the few marks our titles use have plain spellings
const ascii = (s: string) => s.replace(/[–—−]/g, "-").replace(/·/g, "|").replace(/²/g, "2").replace(/³/g, "3").replace(/°/g, " deg ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e\n]/g, "?").replace(/ {2,}/g, " ").trim();

type Field = [tag: number, type: 2 | 3 | 4 | 12, values: number[] | string];
const SIZE = { 2: 1, 3: 2, 4: 4, 12: 8 };
interface Level { nx: number; ny: number; tiles: Uint8Array[]; first: boolean }

/** the grid's bands as one Cloud Optimized GeoTIFF */
export async function encodeGeotiff(g: SurfaceGrid, bands: Band[], meta: TiffMeta): Promise<Uint8Array<ArrayBuffer>> {
  for (const b of bands) if (b.data.length !== g.nx * g.ny) throw new Error(`band ${b.name}: ${b.data.length} cells, the grid has ${g.nx * g.ny}`);
  const nb = bands.length, levels: Level[] = [];
  let cur = bands.map((b) => ({ v: b.data, nx: g.nx, ny: g.ny }));
  for (;;) {
    const { nx, ny } = cur[0], tiles: Promise<Uint8Array>[] = [];
    for (let ty = 0; ty < ny; ty += TILE) for (let tx = 0; tx < nx; tx += TILE) {
      const dv = new DataView(new ArrayBuffer(TILE * TILE * nb * 4));
      for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) for (let k = 0; k < nb; k++)
        dv.setFloat32(((j * TILE + i) * nb + k) * 4, tx + i < nx && ty + j < ny ? cur[k].v[(ty + j) * nx + tx + i] : NaN, true);
      tiles.push(deflate(new Uint8Array(dv.buffer)));
    }
    levels.push({ nx, ny, tiles: await Promise.all(tiles), first: !levels.length });
    if (Math.max(nx, ny) <= TILE) break;
    cur = cur.map((c) => halve(c.v, c.nx, c.ny));
  }
  const { px, x0, y0 } = geoTransform(g), when = meta.date ?? new Date();
  const items = [
    ...Object.entries({ TITLE: meta.title, ...meta.tags }).map(([k, v]) => `<Item name="${xml(k)}">${xml(ascii(v))}</Item>`),
    ...bands.flatMap((b, i) => [`<Item name="DESCRIPTION" sample="${i}" role="description">${xml(b.name)}</Item>`, `<Item name="LONG_NAME" sample="${i}">${xml(ascii(b.description))}</Item>`,
      ...(b.unit ? [`<Item name="UNITTYPE" sample="${i}" role="unittype">${xml(ascii(b.unit))}</Item>`] : [])]),
  ];
  const fields = (l: Level): Field[] => {
    const f: Field[] = [
      [254, 4, [l.first ? 0 : 1]], [256, 4, [l.nx]], [257, 4, [l.ny]], [258, 3, bands.map(() => 32)], [259, 3, [8]], [262, 3, [1]],
      [277, 3, [nb]], [284, 3, [1]], [322, 3, [TILE]], [323, 3, [TILE]], [324, 4, l.tiles.map(() => 0)], [325, 4, l.tiles.map((t) => t.length)],
      ...(nb > 1 ? [[338, 3, bands.slice(1).map(() => 0)] as Field] : []), [339, 3, bands.map(() => 3)], [42113, 2, "nan"],
    ];
    if (l.first) f.push([270, 2, ascii(meta.title)], [305, 2, ascii(meta.software ?? "CalCOFI Explorer")], [306, 2, when.toISOString().slice(0, 19).replace(/-/g, ":").replace("T", " ")],
      [33550, 12, [px, px, 0]], [33922, 12, [0, 0, 0, x0, y0, 0]],
      [34735, 3, [1, 1, 0, 3, 1024, 0, 1, 1, 1025, 0, 1, 1, 3072, 0, 1, 3857]], // projected, pixel is area, EPSG:3857
      [42112, 2, `<GDALMetadata>\n${items.join("\n")}\n</GDALMetadata>`]);
    return f.sort((a, b) => a[0] - b[0]);
  };
  const count = (f: Field) => (typeof f[2] === "string" ? f[2].length + 1 : f[2].length), bytes = (f: Field) => count(f) * SIZE[f[1]], even = (n: number) => n + (n & 1);
  const ifds = levels.map(fields);
  // offsets: header · every IFD with its long values, full image first · the pixels, smallest overview first
  let at = 8; const ifdAt = ifds.map((fs) => { const o = at; at += 2 + 12 * fs.length + 4; for (const f of fs) if (bytes(f) > 4) at += even(bytes(f)); return o; });
  const tileAt: number[][] = levels.map(() => []);
  for (let l = levels.length - 1; l >= 0; l--) for (const t of levels[l].tiles) { tileAt[l].push(at); at += even(t.length); }
  const out = new Uint8Array(new ArrayBuffer(at)), dv = new DataView(out.buffer);
  dv.setUint16(0, 0x4949, true); dv.setUint16(2, 42, true); dv.setUint32(4, ifdAt[0], true);
  ifds.forEach((fs, l) => {
    let p = ifdAt[l], ext = p + 2 + 12 * fs.length + 4;
    dv.setUint16(p, fs.length, true); p += 2;
    for (const f of fs) {
      if (f[0] === 324) f[2] = tileAt[l];
      dv.setUint16(p, f[0], true); dv.setUint16(p + 2, f[1], true); dv.setUint32(p + 4, count(f), true);
      let q = p + 8; if (bytes(f) > 4) { dv.setUint32(p + 8, ext, true); q = ext; ext += even(bytes(f)); }
      if (typeof f[2] === "string") for (let i = 0; i < f[2].length; i++) out[q + i] = f[2].charCodeAt(i);
      else for (const v of f[2]) { if (f[1] === 3) dv.setUint16(q, v, true); else if (f[1] === 4) dv.setUint32(q, v, true); else dv.setFloat64(q, v, true); q += SIZE[f[1]]; }
      p += 12;
    }
    dv.setUint32(p, ifdAt[l + 1] ?? 0, true);
    levels[l].tiles.forEach((t, i) => out.set(t, tileAt[l][i]));
  });
  return out;
}
