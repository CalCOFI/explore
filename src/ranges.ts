// the number boxes of the Refine panel and the title sentence (years, depth band) as pure rules, so a test asserts
// them: a box keeps the text being typed and commits only a complete value (explore#26 — a controlled
// type="number" that wrote +value on every keystroke stored 0 for a cleared box and showed "01973" after it), and
// the year window steps by its own width (explore#27 — ‹ › beside the years, to flip through the record).

/** the committed value of a box's text: a finite number clamped to [min, max] (snapped to `step` above min), or
 *  null for text that is not a number yet (empty, "-", "1e") — the caller keeps the old value */
export function commitNum(text: string, min: number, max: number, step = 1): number | null {
  const t = text.trim();
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  let v = Math.min(max, Math.max(min, +t));
  if (step > 1) v = Math.min(max, min + Math.round((v - min) / step) * step);
  return v;
}

/** may a year box commit while typing? only once the text is a whole four-digit year inside the record —
 *  "1", "19", "197" are steps on the way to 1973, not years to query */
export const yearComplete = (text: string, min: number, max: number) => /^\d{4}$/.test(text.trim()) && +text >= min && +text <= max;

/** a [lo, hi] pair in order (a box can be typed past the other end) */
export const ordered = (a: number, b: number): [number, number] => (a <= b ? [a, b] : [b, a]);

/** the year window moved one step back (dir −1) or forward (+1) by its own width — 1973 → 1974, 1974–1987 →
 *  1988–2001 — held inside [first, last] (the last step is shortened to end on the record's edge); null when the
 *  window already sits at that edge */
export function stepYears(years: [number, number], dir: -1 | 1, first: number, last: number): [number, number] | null {
  const [a, b] = ordered(years[0], years[1]);
  const w = b - a + 1;
  if (dir > 0 ? b >= last : a <= first) return null;
  let na = a + dir * w, nb = b + dir * w;
  if (nb > last) { nb = last; na = Math.max(first, last - w + 1); }
  if (na < first) { na = first; nb = Math.min(last, first + w - 1); }
  return [na, nb];
}

/** what the two year boxes read when the picked data covers `data`: the window cut to those years — a window carried
 *  over from another pick (2019–2023 over data from 2022 only) reads 2022–2022. A window that misses the data
 *  altogether stays as it is, so the boxes still name the filter that emptied the view */
export function yearsInData(years: [number, number], data: [number, number] | null): [number, number] {
  if (!data) return years;
  const a = Math.max(years[0], data[0]), b = Math.min(years[1], data[1]);
  return a <= b ? [a, b] : years;
}

/** the first and last year the picked data covers, from the Time panel's rows (sql/years.sql: every year, under the
 *  other filters). Where a sample without the species counts as 0 (`zeros`) a year that was sampled is a year of data,
 *  found or not, so the span is the years SAMPLED (n_samples); with zeros left out it is the years with a record (n).
 *  null = no year at all */
export function yearsOfData(rows: readonly { year: number; n?: number | null; n_samples?: number | null }[], zeros: boolean): [number, number] | null {
  const ys = rows.filter((r) => Number((zeros ? r.n_samples : r.n) ?? 0) > 0).map((r) => Number(r.year));
  return ys.length ? [Math.min(...ys), Math.max(...ys)] : null;
}

/** the window to STORE after a handle of the year slider moved. The slider draws the stored window cut to the data's
 *  years (yearsInData, then held inside `data`), so an end that was not moved is read from the stored window, never from
 *  the cut one drawn: 1990–2023 over data to 2010 draws 1990–2010, and sliding the first handle to 1995 stores 1995–2023 */
export function yearsEdited(edited: [number, number], shown: [number, number], stored: [number, number], data: [number, number] | null = null): [number, number] {
  const at = (v: number) => (data ? Math.min(data[1], Math.max(data[0], v)) : v);
  return ordered(edited[0] === at(shown[0]) ? stored[0] : edited[0], edited[1] === at(shown[1]) ? stored[1] : edited[1]);
}

/** does a window take in every year of the data? Then it is no filter: the boxes, the slider and the title's popover all
 *  store "all years" for it, so a window never follows the person to the next pick by accident */
export const coversData = (y: [number, number], data: [number, number]) => y[0] <= data[0] && y[1] >= data[1];

/** was the number typed outside [min, max], so the box will snap it to the nearest end? */
export function snaps(text: string, min: number, max: number): boolean {
  const v = commitNum(text, min, max);
  return v != null && v !== +text.trim();
}

/** the line shown when a typed year snaps: why it did. "This selection", not "this dataset" — a season or area
 *  filter narrows the years too. `sampled`: the span is the years sampled (a species with its zeros counted, yearsOfData),
 *  so the line must not say there is "data" only where it was found */
export function yearsNote(data: [number, number] | null, sampled = false): string | null {
  if (!data) return null;
  const span = data[0] === data[1] ? `in ${data[0]} only` : `from ${data[0]} to ${data[1]}`;
  return sampled ? `This selection was sampled ${span}` : `This selection has data ${span.replace(/^in /, "from ")}`;
}
