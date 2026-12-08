// the "Choose what to include" lists, one row per species or measurement (Betty 2026-11-18, option D). A species held by
// two datasets, or a measurement one dataset gives in several versions (CTD oxygen: 2 sensors × 3 correction stages ×
// 2 units), was one line each, under the same name, with nothing to tell them apart. Now:
//   · one row per species (its taxon) or measurement (its name), ticked with one checkbox
//   · ticking it takes the species from every dataset listed, and a measurement's recommended version from each dataset
//     (repScore: the averaged, corrected reading over a single sensor's or an uncorrected one)
//   · "choose" on a ticked row names every dataset and version, in words, to add or drop one
// The picks themselves are unchanged: one per dataset × species / version (ListItem.id), so a link's ?pick= still opens.
// Pure, so tests/builder.rows.test.ts checks the grouping and the words without a browser.
import { repScore } from "../names";
import type { ListItem } from "./data";

export interface Row { id: string; label: string; sci?: boolean; sub: string | null; items: ListItem[] }

/** the rows of one list: a species is its taxon (one per dataset that holds it), a measurement its name */
export function rowsOf(items: ListItem[]): Row[] {
  const m = new Map<string, Row>();
  for (const it of items) {
    const k = it.realm === "bio" ? `bio:${it.key}` : `env:${it.label.toLowerCase()}`;
    let r = m.get(k);
    if (!r) m.set(k, (r = { id: k, label: it.label, ...(it.sci ? { sci: true } : {}), sub: it.sub, items: [] }));
    r.items.push(it);
  }
  return [...m.values()];
}

/** what ticking a row picks: a species from every dataset in the row; a measurement's recommended version from each */
export function defaults(r: Row): string[] {
  if (!r.items.length) return [];
  if (r.items[0].realm === "bio") return r.items.map((it) => it.id);
  const best = new Map<string, ListItem>();
  for (const it of r.items) {
    const b = best.get(it.dataset);
    if (!b || repScore(it.key) < repScore(b.key)) best.set(it.dataset, it);
  }
  return [...best.values()].map((it) => it.id);
}
/** the version a row recommends for this item's dataset */
export const recommended = (r: Row, it: ListItem): boolean => defaults(r).includes(it.id);

/** one version of a measurement, in words, from its key: "oxygen_ml_l_ave_sta_corr" → "average of both sensors,
 *  station-corrected · ml/L". Null when the key says nothing beyond the name. */
export function versionWords(key: string, units?: string | null): string | null {
  const k = key.toLowerCase(), w: string[] = [];
  if (/^r_/.test(k)) w.push("as reported");
  if (/(^|_)btl(_|$)/.test(k)) w.push("bottle");
  if (/_ave(_|$)/.test(k)) w.push("average of both sensors");
  else if (/_1(_|$)/.test(k)) w.push("sensor 1");
  else if (/_2(_|$)/.test(k)) w.push("sensor 2");
  if (/sta_corr/.test(k)) w.push("station-corrected");
  else if (/cruise_corr/.test(k)) w.push("cruise-corrected");
  else if (/_corr(_|$)/.test(k)) w.push("corrected");
  else if (/_(1|2)$/.test(k)) w.push("uncorrected");
  if (/_?rep(?:licate)?\d+$/.test(k)) w.push(`replicate ${k.match(/(\d+)$/)![1]}`);
  const u = units ?? (/umol_kg/.test(k) ? "µmol/kg" : /ml_l/.test(k) ? "ml/L" : /saturation/.test(k) ? "%" : null);
  const s = w.join(", ");
  return s || u ? [s ? s[0].toUpperCase() + s.slice(1) : "", u].filter(Boolean).join(" · ") : null;
}

/** the line under a ticked row: which datasets (and, for a measurement, which version) it is taken from */
export function fromLine(r: Row, picked: Set<string>, dsName: (k: string) => string): string | null {
  const on = r.items.filter((it) => picked.has(it.id));
  if (!on.length || r.items.length < 2) return null;
  const parts = on.map((it) => it.realm === "env" && r.items.filter((x) => x.dataset === it.dataset).length > 1
    ? `${dsName(it.dataset)} (${(versionWords(it.key, it.units) ?? "standard").toLowerCase()})` : dsName(it.dataset));
  const all = on.length === r.items.length;
  const only = !all && new Set(r.items.map((it) => it.dataset)).size > 1 && on.length === 1;
  return `From ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0]}${only ? " only" : ""}`;
}

/** the label on a row's right: its one dataset, or how many, and how many versions */
export function rowTag(r: Row, dsName: (k: string) => string): string {
  const ds = [...new Set(r.items.map((it) => it.dataset))];
  const v = r.items.length > ds.length ? ` · ${r.items.length} versions` : "";
  return (ds.length === 1 ? dsName(ds[0]) : `${ds.length} datasets`) + v;
}
