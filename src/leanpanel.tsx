// the lean layout's pieces (?ui=lean, the "make the common path obvious" pass): the View as step,
// the Where control, the Download bar and the Depth pill. Presentational only — App.tsx owns every piece of state and
// passes plain callbacks, so nothing here reads the URL or the engine. The classic Select / Refine / Share panel is
// untouched; `?ui=lean` (remembered per browser) swaps in the lean body, `?ui=classic` brings the old one back.
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import type { PickerItem } from "./picker";
import { Menu, type MenuItem } from "./ui";
import { LENSES, LENS_ICON, type Lens } from "./state";
import { shownName } from "./spatial_registry";
import { lineStationId } from "./area";
import { compactN, countTip, listings, loadSort, saveSort, sortItems, SUGGESTED_TIP, underHeads, WHAT_SORTS, type WhatSort } from "./pickersort";
import { DATASET_HEADS, DATASET_SUBS, headFor, LIST_HEADS, SIO_DS, SPLIT_ICON, splitCategory } from "./categories";

// ── the view picker ────────────────────────────────────────────────────────────────────────────────────────
// plain names for the six lenses (the lens ids and the state they set are unchanged), each with its lens glyph, so a
// person can tell the views apart without knowing what "hexagons" or "contours" are
export const RAIL_NAME: Record<Lens, string> = { station: "Stations", hex: "Hexagon", contour: "Contour", cruise: "By cruise", region: "By region", section: "Cross-section" };
/** each view as what a person wants to do (the headline) and a fuller line on what it draws and what it is good for */
const GUIDE: Record<Lens, { q: string; a: string }> = {
  station: { q: "Look at CalCOFI line and station data", a: "Find what was sampled, and where, on the CalCOFI line and station grid, current and historical." },
  hex: { q: "See patterns across the full survey region", a: "Every sample, on or off the CalCOFI line and station grid, pooled into hexagons." },
  region: { q: "Compare regions (sanctuaries, wind energy areas, maritime zones, etc.)", a: "Summarises the data inside each named area, so you can compare them." },
  contour: { q: "See how it changes across the water", a: "A colour surface with contour lines, estimated between stations. Used for spotting fronts and gradients." },
  cruise: { q: "Follow a specific cruise", a: "Pick one cruise and follow its track, station by station, to see what that trip found." },
  section: { q: "Look down through the water", a: "A slice from the surface to the bottom along one CalCOFI line, to see how things change with depth." },
};
/** a species has no depth axis (its tows are depth-integrated), so its section runs along the line year by year */
const guideOf = (l: Lens, bio?: boolean) => (bio && l === "section" ? { q: "Look along one CalCOFI line, year by year", a: "A slice along one line of stations, with the years running up the side, to see how it changed over time." } : GUIDE[l]);
export const RAIL_TIP: Record<Lens, string> = Object.fromEntries((Object.keys(GUIDE) as Lens[]).map((l) => [l, `${RAIL_NAME[l]} — ${GUIDE[l].a}`])) as Record<Lens, string>;
// each view's glyph is main's own lens icon (state.ts LENS_ICON, icon-paths.ts): one colour, currentColor, the same
// mark the classic lens picker and the header use. Coloured pictures (viridis dots, hexagons, a gradient) were tried
// here and dropped (Ben, 2026-11-16): beside the map they competed with the data it draws.
function Glyph(p: { l: Lens }) {
  return <span className="vr-th" aria-hidden="true"><Icon name={LENS_ICON[p.l]} /></span>;
}
/** step 4, "View as": the six views as one compact row of little pictures (the chosen one outlined, its name beside the heading),
 *  plus "? Guide", which opens the same views as questions. Replaces the old rail on the map's right edge. */
const VA_SHORT: Record<Lens, string> = { station: "Stations", hex: "Hexagon", contour: "Contour", cruise: "Cruise", region: "Region", section: "Section" };
export function ViewAs(p: { lens: Lens; onLens: (l: Lens) => void; nudge?: Lens | null; bio?: boolean; only?: Lens[]; note?: string }) {
  const [guide, setGuide] = useState<{ top: number; left: number; max: number; w: number } | null>(null);
  // hovering a picture shows its own row of the "Which view?" list beside the panel, while the pointer stays on it
  const [peek, setPeek] = useState<{ l: Lens; top: number; left: number; w: number } | null>(null);
  const peekAt = (l: Lens, el: HTMLElement) => {
    const par = el.closest(".lean-steps")?.getBoundingClientRect(), r = el.getBoundingClientRect();
    const left = (par?.right ?? r.right) + 10, w = Math.min(470, window.innerWidth - left - 12);
    setPeek({ l, left, w, top: Math.max(8, Math.min(r.top - 8, window.innerHeight - 120)) });
  };
  const openGuide = (el: HTMLElement) => {
    const par = el.closest(".lean-steps")?.getBoundingClientRect(), r = el.getBoundingClientRect();
    // sits beside the panel; slides up as far as it needs to, and scrolls inside itself when the window is too short for all six views
    const left = (par?.right ?? r.right) + 10, w = Math.min(470, window.innerWidth - left - 12);
    // it stops above the Time panel when that sits underneath it, and scrolls inside itself if the six views do not fit
    const tp = document.querySelector(".card-years")?.getBoundingClientRect();
    const floor = tp && tp.height > 0 && tp.top > 80 && tp.right > left && tp.left < left + w ? tp.top - 8 : window.innerHeight - 12;
    const top = Math.max(8, Math.min(r.top - 40, floor - 400));
    setGuide({ left, top, w, max: Math.max(220, floor - top) });
  };
  useEffect(() => {
    if (!guide) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setGuide(null); };
    const away = (e: PointerEvent) => { const t = e.target as HTMLElement; if (!t.closest(".vr-guide, .va-gd")) setGuide(null); };
    window.addEventListener("keydown", key); window.addEventListener("pointerdown", away);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointerdown", away); };
  }, [guide]);
  return (
    <section className="group step viewas" data-tour="lens">
      <h4 className="group-title">View as <span className="va-name">· {RAIL_NAME[p.lens]}</span>
        {!p.only && <button type="button" className="va-gd" onClick={(e) => (guide ? setGuide(null) : openGuide(e.currentTarget))} aria-expanded={!!guide}>Which view?</button>}</h4>
      <div className="va-grid" role="group" aria-label="Map view">
        {(p.only ?? LENSES).map((l) => (
          <button key={l} type="button" className={`va-tile${l === p.lens ? " on" : ""}${l === p.nudge && l !== p.lens ? " nudge" : ""}`} aria-pressed={l === p.lens} aria-label={RAIL_NAME[l]} onClick={() => l !== p.lens && p.onLens(l)}
            onMouseEnter={(e) => !guide && !p.only && peekAt(l, e.currentTarget)} onMouseLeave={() => setPeek(null)} onFocus={(e) => !guide && !p.only && peekAt(l, e.currentTarget)} onBlur={() => setPeek(null)}>
            <Glyph l={l} />
            <span className="va-lab">{VA_SHORT[l]}</span>
          </button>))}
      </div>
      {p.note && <div className="hint">{p.note}</div>}
      {peek && !guide && <div className="vr-guide vr-peek" aria-hidden="true" style={{ top: peek.top, left: peek.left, width: peek.w }}>
        <div className={`vm-row${peek.l === p.lens ? " on" : ""}`}>
          <span className="vm-pic"><Glyph l={peek.l} /><i>{RAIL_NAME[peek.l]}</i></span>
          <span className="vm-tx"><b>{guideOf(peek.l, p.bio).q}</b><span>{guideOf(peek.l, p.bio).a}</span></span>
        </div>
      </div>}
      {guide && <div className="vr-guide" role="dialog" aria-label="What each view shows" style={{ top: guide.top, left: guide.left, width: guide.w, maxHeight: guide.max }}>
        <div className="vm-hd">WHAT DO YOU WANT TO DO?</div>
        {LENSES.map((l) => (
          <button key={l} type="button" className={`vm-row${l === p.lens ? " on" : ""}`} onClick={() => { if (l !== p.lens) p.onLens(l); setGuide(null); }}>
            <span className="vm-pic"><Glyph l={l} /><i>{RAIL_NAME[l]}</i></span>
            <span className="vm-tx"><b>{guideOf(l, p.bio).q}</b><span>{guideOf(l, p.bio).a}</span></span>
          </button>))}
      </div>}
    </section>);
}

/** the header's view picker: the chosen view (picture, name, chevron) with its question beside it; click it for the list of all six
 *  views, each with its picture and question. Replaces the row of tabs. */
export function ViewMenu(p: { lens: Lens; onLens: (l: Lens) => void; nudge?: Lens | null; leftAt?: number; bio?: boolean; only?: Lens[]; note?: string }) {
  const [open, setOpen] = useState(false);
  const [x, setX] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const away = (e: PointerEvent) => { const t = e.target as HTMLElement; if (!box.current?.contains(t) && !t.closest?.(".driver-popover")) setOpen(false); };
    window.addEventListener("keydown", key); window.addEventListener("pointerdown", away);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointerdown", away); };
  }, [open]);
  // the list opens where the Time panel opens (just right of the Find-data panel), so it never sits over that panel
  const show = (v: boolean) => {
    if (v && p.leftAt != null && box.current) { const m = document.querySelector(".mapwrap")?.getBoundingClientRect(); setX(m ? m.left + p.leftAt - box.current.getBoundingClientRect().left - 1 : null); }
    setOpen(v);
  };
  const showRef = useRef(show); showRef.current = show;
  useEffect(() => { // the guided tour opens and closes it
    const on = (e: Event) => showRef.current(!!(e as CustomEvent).detail);
    window.addEventListener("cc-viewmenu", on); return () => window.removeEventListener("cc-viewmenu", on);
  }, []);
  const nudge = !!p.nudge && p.nudge !== p.lens && !open;
  return (
    <div ref={box} className="view-menu" data-tour="viewmenu">
      <button type="button" className={`vm-btn${nudge ? " nudge" : ""}`} aria-haspopup="true" aria-expanded={open} title="Change the view" onClick={() => show(!open)}>
        <Glyph l={p.lens} />
        {RAIL_NAME[p.lens]}
        <Icon name={open ? "ui-up" : "ui-down"} size="0.95em" />
      </button>
      {p.note ? <div className="vm-q" title={p.note}><span>{p.note}</span></div>
        : <div className="vm-q" title={guideOf(p.lens, p.bio).a}><b>{guideOf(p.lens, p.bio).q}</b><span>{guideOf(p.lens, p.bio).a}</span></div>}
      {open && <div className="vm-list" data-tour="viewlist" role="group" aria-label="Map view" style={x != null ? { left: x } : undefined}>
        <div className="vm-hd">WHAT DO YOU WANT TO DO?</div>
        {(p.only ?? LENSES).map((l) => (
          <button key={l} type="button" className={`vm-row${l === p.lens ? " on" : ""}`} aria-pressed={l === p.lens} onClick={() => { if (l !== p.lens) p.onLens(l); setOpen(false); }}>
            <span className="vm-pic"><Glyph l={l} /><i>{RAIL_NAME[l]}</i></span>
            <span className="vm-tx">{p.note ? <span>{p.note}</span> : <><b>{guideOf(l, p.bio).q}</b><span>{guideOf(l, p.bio).a}</span></>}</span>
          </button>))}
      </div>}
    </div>);
}

// ── Where ─────────────────────────────────────────────────────────────────────────────────────────────
/** "Draw an area" lets you draw a freehand shape on the map as the area filter, "Pick a region" opens the region choice; the one in
 *  force is filled and carries its own × (so there is no separate "clear" line). Nothing picked = the whole survey area.
 */
export function WhereControl(p: { kind: "box" | "region" | null; drawing?: boolean; onDraw: () => void; onRegion: () => void; onClear: () => void }) {
  const one = (on: boolean, label: string, tip: string, go: () => void) => (
    <span className={`wc-wrap${on ? " on" : ""}`}>
      <button type="button" className="wc-btn" aria-pressed={on} title={tip} onClick={go}>{label}</button>
      {on && <button type="button" className="wc-x" aria-label={`clear: ${label}`} title="clear" onClick={p.onClear}>×</button>}
    </span>);
  return (
    <div className="where-ctl" role="group" aria-label="where">
      {one(p.kind === "box" || !!p.drawing, p.drawing ? "Draw on the map…" : "Draw an area", "draw any shape on the map, like a lasso: only samples inside it count (Esc cancels)", p.onDraw)}
      {one(p.kind === "region", "Pick a region", "only samples inside a named area — a sanctuary, a basin, a boundary layer", p.onRegion)}
    </div>);
}

/** a text box with a themed suggestion list (the browser's own <datalist> popup is a white box that ignores the theme):
 *  opens on focus, filters as you type, a click fills the box; the list is fixed to the box so no panel clips it */
function Suggest(p: { value: string; onChange: (v: string) => void; options: number[]; placeholder: string; label: string; onKeyDown: (e: React.KeyboardEvent) => void }) {
  const [open, setOpen] = useState(false), [at, setAt] = useState<{ x: number; y: number; w: number } | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const shown = p.options.filter((o) => String(o).startsWith(p.value.trim()) && String(o) !== p.value.trim());
  const show = () => { const r = box.current?.getBoundingClientRect(); if (r) setAt({ x: r.left, y: r.bottom + 4, w: r.width }); setOpen(true); };
  return (
    <>
      <input ref={box} className="ls-in" inputMode="decimal" placeholder={p.placeholder} value={p.value} aria-label={p.label} autoComplete="off"
        onChange={(e) => { p.onChange(e.target.value); show(); }} onFocus={show} onBlur={() => setOpen(false)}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); p.onKeyDown(e); }} />
      {open && at && shown.length > 0 && (
        <div className="ls-list" role="listbox" style={{ left: at.x, top: at.y, minWidth: Math.max(at.w, 72) }}>
          {shown.map((o) => <button key={o} type="button" role="option" aria-selected={false} className="ls-opt" onMouseDown={(e) => e.preventDefault()} onClick={() => { p.onChange(String(o)); setOpen(false); }}>{o}</button>)}
        </div>)}
    </>);
}

/** the boundary layer, as a themed list grouped by the registry's own groups (Energy and industry, Conservation …) with a
 *  check on the current one — in place of the browser's white <select>. Esc / a click outside closes; ↑ ↓ move. */
export function LayerSelect(p: { value: string; groups: { group: string; names: string[] }[]; onChange: (v: string) => void; label: string; labelOf?: (n: string) => string; whyOf?: (n: string) => string | null; placeholder?: string; onOpen?: () => void }) {
  const nameOf = p.labelOf ?? shownName;
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null);
  // the list hangs just under its box, inside the panel (absolutely placed in the box's wrapper): it scrolls with the panel in
  // the same frame and is as wide as the box — the same frame as the cruise lists
  const show = () => { setOpen(true); p.onOpen?.(); };
  useEffect(() => {
    if (!open) return;
    pop.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    const away = (e: MouseEvent) => { if (!pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  const move = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(pop.current?.querySelectorAll<HTMLElement>("button.lsel-opt:not(:disabled)") ?? [])]; const i = items.indexOf(document.activeElement as HTMLElement);
    items[Math.max(0, Math.min(items.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
  };
  return (
    <div className={`lsel-wrap${open ? " open" : ""}`}>
      <button ref={btn} type="button" className={`lsel-btn${open ? " open" : ""}`} aria-haspopup="listbox" aria-expanded={open} aria-label={p.label}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); show(); } }}>
        {p.value ? <span>{nameOf(p.value)}</span> : <span className="lsel-ph">{p.placeholder ?? "choose…"}</span>}<Icon name="ui-down" size="0.95rem" />
      </button>
      {open && (
        <div ref={pop} className="lsel-pop anchored" role="listbox" aria-label={p.label} onKeyDown={move}>
          {p.groups.map((g) => <div key={g.group} role="group" aria-label={g.group}>
            <div className="lsel-gh">{g.group}</div>
            {g.names.map((n) => { const why = p.whyOf?.(n) ?? null; return <button key={n} type="button" role="option" aria-selected={n === p.value} aria-disabled={!!why} disabled={!!why} title={why ?? undefined} className={`lsel-opt${n === p.value ? " on" : ""}${why ? " off" : ""}`}
              onClick={() => { p.onChange(n); setOpen(false); btn.current?.focus(); }}><span>{nameOf(n)}{why ? ` — ${why}` : ""}</span>{n === p.value && <Icon name="ui-check" size="0.95rem" />}</button>; })}
          </div>)}
        </div>)}
    </div>);
}

/** Line / Station: add CalCOFI lines (90) and, if you want, one station on a line (90 / 55), in any combination; each one
 *  is a chip with its own ×. Enter or "Add" puts it in; the line box suggests the lines the grid has. */
export function LineStation(p: { lines: number[]; stationsOf: (line: number) => number[]; items: { line: number; station: number | null }[]; unmatched: { line: number; station: number | null }[]; onSet: (items: { line: number; station: number | null }[]) => void; onClear: () => void }) {
  const [l, setL] = useState(""), [st, setSt] = useState("");
  const add = () => {
    const line = Number(l), station = st.trim() === "" ? null : Number(st);
    if (l.trim() === "" || !Number.isFinite(line) || (station != null && !Number.isFinite(station))) return;
    if (!p.items.some((i) => i.line === line && i.station === station)) p.onSet([...p.items, { line, station }]);
    setL(""); setSt("");
  };
  const key = (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  const lab = lineStationId; // CalCOFI's standard ID: "090.0 070.0", or "Line 090.0" for a whole line
  return (
    <div className={`line-station${p.items.length ? " on" : ""}`} role="group" aria-label="lines and stations">
      <span className="ls-lab">Line</span>
      <Suggest value={l} onChange={(v) => { setL(v); setSt(""); }} options={p.lines} placeholder="e.g. 90" label="CalCOFI line" onKeyDown={key} />
      <span className="ls-lab">Station</span>
      <Suggest value={st} onChange={setSt} options={Number.isFinite(Number(l)) && l.trim() !== "" ? p.stationsOf(Number(l)) : []} placeholder="any" label="station on that line (optional)" onKeyDown={key} />
      <button type="button" className="ls-add" disabled={l.trim() === ""} onClick={add} title="add this line / station — add as many as you like">+ Add</button>
      {p.items.length > 0 && <div className="ls-chips">
        {p.items.map((i) => <span key={`${i.line}/${i.station}`} className="ls-chip">{lab(i)}<button type="button" aria-label={`remove ${lab(i)}`} onClick={() => p.onSet(p.items.filter((x) => x !== i))}>×</button></span>)}
        {p.items.length > 1 && <button type="button" className="linkish" onClick={p.onClear}>Clear</button>}
      </div>}
      {p.unmatched.length > 0 && <div className="ls-warn">No such station: {p.unmatched.map(lab).join(", ")}.</div>}
    </div>);
}

// ── the Download bar ───────────────────────────────────────────────────────────────────────────────────
/** how many rows, one prominent Download CSV (the data behind the view, filters applied) with the Zip package beside it,
 *  and a row of small tools: How to cite, Copy link and More ▾ — the picture of the whole view, the numbers it shows, the
 *  citation as text or BibTeX, the code, and the SQL & timing card. It stays pinned to the panel's bottom (style.css), so
 *  it is reachable without scrolling whatever the steps above it hold. */
export interface DownloadMore { picture: (how: "copy" | "download") => void; numbers: () => void; numbersLabel: string; cite: (kind: "text" | "bibtex") => void; timing: () => void; timingOn: boolean }
/** the way from this view to the Query Builder (src/queryurl.ts queryHref): its address with the view's species or
 *  measurement picked, and what the link carries, said in its title */
export interface QueryLink { href: string; title: string }
/** "this, as a table, with other datasets": the Explorer's one link to the Query Builder, under the downloads */
export function QueryLinkRow(p: { query: QueryLink }) {
  return <a className="dl-query" href={p.query.href} title={p.query.title} data-query-link><Icon name="ui-data" size="0.95rem" /><span>Build a table across datasets</span><b>Query Builder<Icon name="ui-right" size="0.8rem" /></b></a>;
}
export const TIF_TIP = "the contoured surface as a raster: a Cloud Optimized GeoTIFF of the computed values and, for kriging and splines, their error, in Web Mercator. It is not clipped at the coast";
export function DownloadBar(p: { onTif?: () => void; tifReady?: boolean; count: ReactNode; countInfo?: string; sub?: ReactNode; busy: string | null; disabled: boolean; onCsv: () => void; onZip: () => void; onCopy: (k: "sql" | "r" | "py") => void; onCite: () => void; onLink: () => void; onReset?: () => void; onPreview?: () => void; previewOn?: boolean; more?: DownloadMore; query?: QueryLink | null; code?: boolean; tips?: { csv: string; zip: string } }) {
  const m = p.more;
  const moreItems: MenuItem[] = [
    ...(m ? [
      { label: "Picture of the view", icon: "ui-image" as IconName, hint: "PNG, stamped with the selection and link", onSelect: () => m.picture("download") },
      { label: "Copy the picture", icon: "ui-copy" as IconName, hint: "to the clipboard", onSelect: () => m.picture("copy") },
      { label: "Numbers shown", icon: "ui-data" as IconName, hint: m.numbersLabel, onSelect: m.numbers },
      { label: "Copy the citation", icon: "ui-cite" as IconName, hint: "plain text, every dataset in view", onSelect: () => m.cite("text") },
      { label: "Copy BibTeX", icon: "ui-code" as IconName, hint: "one @misc per dataset", onSelect: () => m.cite("bibtex") },
    ] : []),
    ...(p.code === false ? [] : [
      { label: "Copy SQL", icon: "ui-code" as IconName, hint: "the query this view ran", onSelect: () => p.onCopy("sql") },
      { label: "Copy R code", icon: "ui-code" as IconName, onSelect: () => p.onCopy("r") },
      { label: "Copy Python code", icon: "ui-code" as IconName, onSelect: () => p.onCopy("py") },
    ]),
    ...(m ? [{ label: m.timingOn ? "Hide SQL & timing" : "Show SQL & timing", icon: "ui-sql" as IconName, hint: "the queries and how long they took", onSelect: m.timing, selected: m.timingOn }] : []),
  ];
  return (
    <div className="dl-foot" data-tour="share">
      <div className="dl-count"><b>{p.count}</b>{p.countInfo && <span className="info" tabIndex={0} role="img" aria-label={p.countInfo} data-tip={p.countInfo}><Icon name="ui-about" size="0.95rem" /></span>}</div>
      {p.sub && <div className="dl-sub">{p.sub}</div>}
      <div className="dl-split">
        {p.onPreview && <button type="button" className="dl-preview" aria-pressed={!!p.previewOn} aria-label="Preview data" title="Preview data" onClick={p.onPreview}><Icon name="ui-preview" size="1.15rem" /></button>}
        <button type="button" className="dl-main" disabled={p.disabled || !!p.busy} onClick={p.onCsv} title={p.tips?.csv ?? "the data behind this view: every observation, with your filters applied, as one CSV"}>
          <Icon name="ui-download" />{p.busy ?? "Download CSV"}</button>
        <button type="button" className="dl-zip" disabled={p.disabled || !!p.busy} onClick={p.onZip} title={p.tips?.zip ?? "everything as a package: the data, the numbers shown, the citation, and the exact SQL, R and Python"}><Icon name="ui-download" size="0.9rem" />Zip</button>
      </div>
      {p.onTif && <button type="button" className="dl-tif" data-tif disabled={p.disabled || !p.tifReady || !!p.busy} onClick={p.onTif} title={TIF_TIP}><Icon name="ui-download" size="0.95rem" />Surface as GeoTIFF</button>}
      <div className="dl-tools">
        <button type="button" className="dl-tool" onClick={p.onCite} title="the sources and citations for this view"><Icon name="ui-cite" size="0.95rem" />How to cite</button>
        <button type="button" className="dl-tool" onClick={p.onLink} title="copy a link that reopens this exact view"><Icon name="ui-link" size="0.95rem" />Copy link</button>
        {moreItems.length > 0 && <Menu className="dl-tool-menu dl-more" icon="ui-more" label="More" align="right" title="the picture of the view, the numbers shown, the citation as text or BibTeX, the code, and the SQL & timing" items={moreItems} />}
        {p.onReset && <button type="button" className="dl-tool" onClick={p.onReset} title="back to the defaults: Stations, all years, all seasons, all depths, everywhere — keeps your pick">Reset all</button>}
      </div>
      {p.query && <QueryLinkRow query={p.query} />}
    </div>);
}

// ── Depth ──────────────────────────────────────────────────────────────────────────────────────────────
/** a plain labelled pill under the variable, drawn only for a pick that has a depth axis; it pulses once when one arrives
 *  (App.tsx's depthPulse) and opens the Depth panel. No chip, no icon-only button */
export function DepthPill(p: { available: boolean; open: boolean; pulse: boolean; onClick: () => void; band?: [number, number]; children?: ReactNode; preview?: ReactNode }) {
  if (!p.available) return null;
  return (<div className="depth-wrap">
    <button type="button" className={`depth-row${p.open ? " on" : ""}${p.pulse ? " pulse" : ""}`} aria-expanded={p.open} onClick={p.onClick}
      title="open the depth profile — drag the band there to choose the depths"><Icon name="ui-tune" />
      <span className="dr-t">Depth profile{p.band && <b>{p.band[0]}–{p.band[1]} m</b>}</span>{p.preview}<Icon name={p.open ? "ui-down" : "ui-right"} size="0.95rem" className="dr-chev" /></button>{p.children}</div>);
}

// ── the What picker (the mockup's, opening in place like the station app's By Category list) ─────────────────────
// One search box over species AND measurements; below it "Marine life" and "The water" list their categories (or datasets), a count
// on each; a row opens in place to its items (name, then the scientific name or description). Typing searches everything.
const PLAIN_CAT: Record<string, string> = {
  "Physical Oceanography": "Water properties", "Nutrients & Chemistry": "Nutrients and chemistry", "Carbonate System": "Carbonate chemistry",
  "Productivity & Pigments": "Chlorophyll", "Meteorology & Sea State": "Weather and sea state", "Euphausiids (Krill)": "Krill",
  "Seabirds & Marine Mammals": "Seabirds and mammals", "Mesopelagic Fish": "Mesopelagic fish", "Picoplankton & Bacteria": "Picoplankton and bacteria",
  "Fish Eggs & Larvae": "Fish eggs and larvae",
};
// category names in Title Case (Betty 2026-11-10): "Water Properties", "Nutrients and Chemistry"; the small words stay
// lower case and a word with its own capitals (eDNA) is left as it is
const SMALL = new Set(["and", "or", "of", "the", "a", "an", "in", "on", "at", "to", "by", "for"]);
const titleCase = (x: string) => x.split(" ").map((w, i) => (i > 0 && SMALL.has(w.toLowerCase())) ? w.toLowerCase() : /[A-Z]/.test(w.slice(1)) ? w : w[0].toUpperCase() + w.slice(1)).join(" ");
export const plainCat = (c: string) => titleCase(PLAIN_CAT[c] ?? c.replace(/ & /g, " and "));
const norm = (x: string | null | undefined) => (x ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// singular and plural find each other: "anchovies" ⇄ "anchovy", "krills" ⇄ "krill", "fishes" ⇄ "fish"
const stem = (w: string) => w.length < 4 ? w : /ies$/.test(w) ? w.slice(0, -3) + "y" : /(ch|sh|ss|x|z)es$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) ? w.slice(0, -1) : /ie$/.test(w) ? w.slice(0, -2) + "y" : w;
const stemmed = (x: string) => norm(x).replace(/[a-z]+/g, stem);
const sortKey = (x: string) => norm(x).replace(/^(the|a|an)\s+/, "").replace(/^[^a-z0-9]+/, "");
const CAP = 60;
type Kind = "life" | "water";
// the order people reach for: temperature, oxygen, carbon, chlorophyll first; then the life: fish and zooplankton, mammals, krill, mesopelagic fish, phytoplankton (Betty 2026-11-10)
const ORDER = ["Water properties", "Nutrients and chemistry", "Carbonate chemistry", "Chlorophyll", "Weather and sea state",
  "Fish eggs and larvae", "Zooplankton", "Seabirds", "Marine mammals", "Seabirds and mammals", "Krill", "Mesopelagic fish", "Phytoplankton", "Picoplankton and bacteria", "Genomics and eDNA"];
// inside a category: the measurements everyone knows first (temperature, salinity, oxygen …), then the rest by how much data
// there is, derived ones after the measured ones — not A–Z
const KNOWN = ["temperature", "salinity", "oxygen", "chlorophyll", "nitrate", "phosphate", "silicate", "nitrite", "ammon", "ph", "alkalinity", "inorganic carbon", "density", "productivity", "fluorescence", "pressure"];
const famousness = (it: PickerItem) => { const l = it.label.toLowerCase(), i = KNOWN.findIndex((k) => (k === "ph" ? /\bph\b/.test(l) : l.includes(k))); return i < 0 ? 99 : i; };
// the secondary versions of a measurement sink below the headline ones (Betty 2026-11-10): a single sensor, an
// uncorrected / raw / pre-QC / reported value, an underway TSG unit, a replicate, a model prediction, an unidentified code,
// a retired definition, instrument housekeeping (sensor temperature, voltage, flow rate)
const SECONDARY = /\b(sensor\s*\d|uncorrected|raw|pre-?qc|reported|tsg|unit\s*\d|replicate|rep\s*\d|model-predicted|predicted|unidentified|unconfirmed|cruise-corrected|second unit|retired|sensor temperature|voltage|flow rate)\b/i;
const SECONDARY_KEY = /(^r_|_[12]$|_[12]_|_rep\d|^tsg|^pred_|^unknown_|_cruise_corr$)/i;
const secondary = (it: PickerItem) => (SECONDARY.test(`${it.label} ${it.desc ?? ""}`) || SECONDARY_KEY.test(it.key) ? 1 : 0);
// topics inside an environmental category (Betty 2026-11-10: "groups within, like temperature, salinity, depth"). Tested in
// this order (instrument and weather first, so "oxygen sensor temperature" and "air temperature" do not land in Temperature);
// shown in TOPIC_SHOW order. Matched on the row's name, description and key.
const TOPIC_TEST: [string, RegExp][] = [
  ["Instrument", /sensor temperature|voltage|flow rate|bottle trip|retired|valve|dic system/i],
  ["Weather", /\bwind|\bair\b|humidity|barometric|atmospheric|cloud|weather|\bwave|swell|sea state|visibility|dew point|wet bulb|dry bulb|psychrometer/i],
  ["Depth & mixed layer", /^(mixed-layer depth|pycnocline depth)/i],   // before Temperature/Density: "Mixed-Layer Depth (Temperature −0.2 °C)" is a depth
  ["Productivity", /incubation|productivity|\b14c\b|\bc14|assimilation/i],
  ["Chlorophyll & pigments", /chlorophyll|phaeo|pigment|fluoresc|hplc|xanthin|carotene|fuco/i],
  ["Carbon", /inorganic carbon|alkalinity|\bph\b|\bdic\b|co2|carbonate|aragonite|calcite/i],
  ["Nutrients", /nitrate|nitrite|phosphate|silicate|ammon/i],
  ["Organic carbon & iron", /organic carbon|organic nitrogen|\biron\b/i],
  ["Oxygen", /oxygen|hypoxic/i],
  ["Density", /density|sigma|buoyancy|pycnocline|specific volume|dynamic height|sound velocity/i],
  ["Temperature", /temperature|\bsst\b|\btemp\b|spice|spicin/i],
  ["Salinity", /salinity|conductivity/i],
  ["Depth & mixed layer", /depth|mixed-layer|mixed layer|pressure/i],
  ["Light & clarity", /\bpar\b|photosynth|light|transmiss|beam attenuation|secchi|irradiance/i],
];
const TOPIC_SHOW = ["Temperature", "Salinity", "Oxygen", "Density", "Depth & mixed layer", "Nutrients", "Organic carbon & iron", "Carbon", "Chlorophyll & pigments", "Productivity", "Light & clarity", "Weather", "Other", "Instrument"];
// Fish Eggs and Larvae holds more than fish: the ichthyoplankton nets also catch squid and other invertebrates. The rows split
// by the taxon's class (Betty 2026-11-10). Egg vs larva is not a property of a species — it is the life stage, chosen after picking.
const FISH_CLASS = /teleostei|actinopter|elasmobranch|chondrichth|holocephal|myxini|petromyzont|sarcopteryg|cephalaspidomorph/i;
const BIO_TOPIC_SHOW = ["Fish", "Squid and octopus", "Other invertebrates", "Class not recorded"];
const bioTopicOf = (it: PickerItem) => {
  const c = it.groups?.class && it.groups.class !== "—" ? it.groups.class : "";
  if (FISH_CLASS.test(c) || (!c && /\b(fish|teleost)/i.test(`${it.label} ${it.sub ?? ""}`))) return "Fish";
  if (/cephalopod/i.test(c)) return "Squid and octopus";
  return c ? "Other invertebrates" : "Class not recorded";
};
const BIO_SPLIT = new Set(["Fish Eggs & Larvae"]);
const topicOf = (it: PickerItem) => { const t = `${it.label} ${it.desc ?? ""} ${it.key.replace(/_/g, " ")}`; return TOPIC_TEST.find(([, re]) => re.test(t))?.[0] ?? "Other"; };
const orderOf = (name: string) => { const i = ORDER.findIndex((o) => o.toLowerCase() === name.toLowerCase()); return i < 0 ? 99 : i; };
/** "Suggested", the picker's own order inside a category: named before unnamed codes, headline before secondary versions,
 *  the well-known measurements first, measured before derived, then most observations, then the name */
const suggestedCmp = (a: PickerItem, b: PickerItem) => (a.order ?? 99) - (b.order ?? 99) || Number(!!a.unnamed) - Number(!!b.unnamed) || secondary(a) - secondary(b) || famousness(a) - famousness(b) || Number(!!a.badge) - Number(!!b.badge) || b.n - a.n || sortKey(a.label).localeCompare(sortKey(b.label), undefined, { numeric: true }) || a.key.localeCompare(b.key);
/** the number a row shows: listed under one dataset (By dataset), that dataset's observations; else all of them */
const rowCount = (it: PickerItem) => (it.inDs && it.dsN?.[it.inDs] != null ? it.dsN[it.inDs] : it.n);

export function WhatPicker(p: {
  items: PickerItem[]; isOrganism: (key: string) => boolean; value: string; onPick: (key: string, dataset?: string) => void; onClose: () => void;
  iconOf: (category: string) => IconName | undefined; rank: (category: string) => number; dsShort: (dk: string) => string; dsName?: (dk: string) => string; loading?: string | null;
}) {
  const dsName = p.dsName ?? p.dsShort; // the dataset's full name ("CalCOFI Bottle Database"), never the shorthand
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"category" | "dataset">("category");
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState<string | null>(null);
  const [ex, setEx] = useState<string | null>(null); // the measurement whose dataset choices are showing
  // Sort by: Suggested (the order below) · Most observations · Name A–Z, within each category and topic and over the search
  // results; remembered per browser, never in the link (pickersort.ts)
  const [sortBy, setSortByRaw] = useState<WhatSort>(loadSort);
  const setSortBy = (k: WhatSort) => { setSortByRaw(k); saveSort(k); };
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const kindOf = (it: PickerItem): Kind => (p.isOrganism(it.key) ? "life" : "water");
  const catOf = (it: PickerItem) => it.groups?.category ?? "Other";
  // By category: one group per row. By dataset: a row made in several datasets is listed under EACH of them (Betty
  // 2026-11-10 — "Sea Temperature" under the bottle AND the CTD dataset), tagged with that dataset so a click picks it directly
  // A method category (eDNA) also lists every species its datasets record, as that dataset's row (listings, pickersort.ts)
  const groupsOf = (it: PickerItem): { g: string; ds?: string }[] => (tab === "category" ? listings(it.alsoIn, catOf(it)).map((l) => ({ g: l.category, ds: l.dataset }))
    : it.datasets?.length ? it.datasets.map((d) => ({ g: d, ds: d })) : [{ g: "—" }]);
  const isSel = (it: PickerItem) => it.key === p.value || !!it.alt?.includes(p.value);
  const sections = useMemo(() => {
    const m = new Map<string, { id: string; kind: Kind; name: string; cat: string; icon?: IconName; items: PickerItem[] }>();
    for (const it of p.items) for (const { g, ds } of groupsOf(it)) {
      const split = tab === "category" ? splitCategory(g, it.groups?.class ?? "", it.label) : undefined;
      const k = kindOf(it), id = `${k}|${split ?? g}`;
      const e = m.get(id) ?? { id, kind: k, name: tab === "category" ? plainCat(split ?? g) : dsName(g), cat: g, icon: split ? SPLIT_ICON[split] : undefined, items: [] };
      // the copy carries its dataset's count, so Suggested orders a method category by what the rows show
      e.items.push(ds ? { ...it, inDs: ds, ...(tab === "category" ? { n: it.dsN?.[ds] ?? it.n } : {}), ...DATASET_SUBS[ds]?.(it.groups?.class ?? "") } : it); m.set(id, e);
    }
    const by = (kind: Kind) => [...m.values()].filter((e) => e.kind === kind)
      .sort((a, b) => (tab === "category" ? orderOf(a.name) - orderOf(b.name) || p.rank(a.cat) - p.rank(b.cat) : 0) || a.name.localeCompare(b.name))
      .map((e) => ({ ...e, items: sortItems(e.items, sortBy, suggestedCmp, rowCount) }));
    return { life: by("life"), water: by("water") };
  }, [p.items, tab, sortBy]);
  const toks = norm(q).split(/\s+/).filter(Boolean);
  const found = useMemo(() => {
    if (!toks.length) return null;
    const hay = (it: PickerItem) => { const t = `${it.label} ${it.sub ?? ""} ${it.desc ?? ""} ${it.search ?? ""} ${it.key}`; return norm(t) + " " + stemmed(t); };
    const lead = (it: PickerItem) => (norm(it.label).startsWith(toks[0]) ? 0 : 1);
    // Suggested, for a search: the names that start with the first word first (then as inside a category)
    const hits = p.items.filter((it) => toks.every((t) => { const h = hay(it); return h.includes(t) || h.includes(stem(t)); }));
    return sortItems(hits, sortBy, (a, b) => Number(!!a.unnamed) - Number(!!b.unnamed) || lead(a) - lead(b) || secondary(a) - secondary(b) || (a.order ?? 99) - (b.order ?? 99) || b.n - a.n || a.label.localeCompare(b.label));
  }, [p.items, q, sortBy]);
  // a measurement made in several datasets (bottle, CTD …) is never picked for you: the row opens in place and you choose the dataset
  const choicesOf = (it: PickerItem) => {
    // a species counted in several datasets (anchovy: CUFES eggs, ichthyoplankton …) opens the same chooser (Betty 2026-11-10)
    if (p.isOrganism(it.key)) return (it.datasets?.length ?? 0) > 1 ? it.datasets!.map((d) => ({ key: it.key, ds: d })) : null;
    const seen = new Set<string>(), out: { key: string; ds: string }[] = [];
    for (const v of it.variants?.length ? it.variants : [{ key: it.key, datasets: it.datasets ?? [] }]) for (const d of v.datasets) if (!seen.has(d)) { seen.add(d); out.push({ key: v.key, ds: d }); }
    return out.length > 1 ? out : null;
  };
  // the row's observations, short ("1.2k obs"), right-aligned on its first line; the hover and screen readers get the exact number
  const count = (it: PickerItem) => {
    const n = rowCount(it), one = it.inDs && it.dsN?.[it.inDs] != null, k = it.datasets?.length ?? 0;
    const where = one ? `in ${dsName(it.inDs!)}` : k > 1 ? `across ${k} datasets` : k === 1 ? `in ${dsName(it.datasets![0])}` : "";
    const tip = countTip(n, p.isOrganism(it.key) ? "observations (all life stages)" : "observations", where);
    return <span className="wp-n" role="img" aria-label={tip} title={tip}>{compactN(n)} obs</span>;
  };
  // quiet = the count is already on the first line, so the second line does not repeat it
  const line2 = (it: PickerItem, second: string | undefined, quiet = false, extra?: ReactNode) => <span className="wp-l2">{second ? <small className={it.subItalic ? "i" : ""}>{second}</small> : <span className="wp-l2-gap" />}{extra}{it.noCount || quiet ? null : count(it)}</span>;
  const headOf = (it: PickerItem, list?: string) => {
    // a row the dedicated whale survey records sits under its header (its own copy, or a combined row), not under "incidental"
    if (it.datasets?.includes(SIO_DS) && (!it.inDs || it.inDs === SIO_DS)) return DATASET_HEADS[SIO_DS];
    const lh = list ? LIST_HEADS[list] : undefined;
    if (lh && it.datasets?.includes(lh.dataset)) return lh.head;
    return it.inDs ? DATASET_HEADS[it.inDs] : headFor(it.datasets ?? [], catOf(it));
  };
  // a long header wraps only after the "·", never inside one of its two halves
  const unbroken = (head: string) => head.split(" · ").map((x) => x.replace(/ /g, "\u00a0")).join("\u00a0· ");
  // the split list a row is in under By category ("Marine Mammals"), for headers that belong to that list
  const listOf = (it: PickerItem) => (tab === "category" ? splitCategory(catOf(it), it.groups?.class ?? "", it.label) : undefined);
  const itemBtn = (it: PickerItem, tag?: string, inSearch?: boolean) => {
    const first = p.isOrganism(it.key) ? it.sub : it.desc ?? it.sub;
    // search results have no headers, so the row says it itself
    const head = inSearch ? headOf(it, listOf(it)) : undefined;
    const second = head ? [first, head].filter(Boolean).join(" · ") : first;
    // listed under one dataset (By dataset): no chooser — the click opens this row's data from THAT dataset
    if (it.inDs) {
      const v = it.variants?.find((x) => x.datasets.includes(it.inDs!));
      return <button key={it.key} type="button" className={`wp-item${isSel(it) ? " on" : ""}`} onClick={() => p.onPick(v?.key ?? it.key, it.inDs)} title={it.tip ?? it.desc}>
        <span className={`wp-name${it.sci ? " sci" : ""}`}>{it.label}{it.badge && <i className="badge">{it.badge}</i>}</span>{tag && <em>{tag}</em>}
        {!it.noCount && count(it)}{line2(it, second, true)}</button>;
    }
    const ch = choicesOf(it), isOpen = !!ch && ex === it.key;
    // a click on the row just opens it — the app picks the dataset (Betty 2026-11-10: step 1 asks one thing). The quiet
    // "N datasets" beside it is its own button, for whoever wants a particular one
    const btn = <button key={it.key} type="button" className={`wp-item${isSel(it) ? " on" : ""}${ch ? " multi" : ""}`}
      onClick={() => p.onPick(it.key)} title={it.tip ?? it.desc}>
      <span className={`wp-name${it.sci ? " sci" : ""}`}>{it.label}{it.badge && <i className="badge">{it.badge}</i>}</span>{tag && <em>{tag}</em>}
      {!ch && !it.noCount && count(it)}{line2(it, second, !ch)}</button>;
    if (!ch) return btn;
    return <div key={it.key} className="wp-itemwrap"><div className="wp-itemrow">{btn}
      <button type="button" className="wp-nds-btn" aria-expanded={isOpen} onClick={() => setEx(isOpen ? null : it.key)} title="this is in several datasets — choose one yourself">
        {ch.length} datasets <Icon name={isOpen ? "ui-up" : "ui-down"} size="0.7rem" /></button></div>
      {isOpen && <div className="wp-ds" role="group" aria-label="choose a dataset">
        <div className="wp-ds-h">Or choose a dataset</div>
        {ch.map((c) => <button key={c.ds} type="button" className="wp-dsrow" onClick={() => p.onPick(c.key, c.ds)}><span className="wp-dsname">{dsName(c.ds)}</span><span className="wp-dsgo" aria-hidden="true">→</span></button>)}
      </div>}</div>;
  };
  // the category's pill counts what it lists — species or measurements — not observations (those are on each row)
  const badgeTip = (kind: Kind, n: number) => `${n.toLocaleString()} ${kind === "life" ? (n === 1 ? "species or other taxon" : "species and other taxa") : n === 1 ? "measurement" : "measurements"} listed ${tab === "category" ? "in this category" : "from this dataset"} (a count of items, not of observations)`;
  // Sort by sits on the first section's header line, at the right (Betty 2026-12-01); a search result list has no header, so it keeps its own row
  const sortRow = <div className="wp-sortrow" title={sortBy === "suggested" ? SUGGESTED_TIP : undefined}>
    <span className="wp-sort-l">Sort by</span><StatPick value={sortBy} options={WHAT_SORTS} onChange={(k) => setSortBy(k as WhatSort)} label="Sort by" />
  </div>;
  const section = (title: string, rows: typeof sections.life, first = false) => rows.length ? <>
    <div className="wp-sec wp-sec-sort"><span>{title}</span>{first && sortRow}</div>
    <div className="wp-list">{rows.map((g) => {
      const on = open === g.id, ic = tab === "category" ? g.icon ?? p.iconOf(g.cat) : undefined, lim = all === g.id ? g.items.length : CAP;
      return <div key={g.id} className={`wp-group${on ? " open" : ""}`}>
        <button type="button" className="wp-row" aria-expanded={on} onClick={(e) => {
          // opening just opens: the clicked row stays exactly where it is on screen, even when another group above it closes
          const btn = e.currentTarget, box = btn.closest(".lean-steps") as HTMLElement | null, y0 = btn.getBoundingClientRect().top;
          setOpen(on ? null : g.id); setAll(null);
          requestAnimationFrame(() => requestAnimationFrame(() => { if (box && btn.isConnected) box.scrollTop += btn.getBoundingClientRect().top - y0; }));
        }}>
          {tab === "category" && <span className="wp-ic">{ic && <Icon name={ic} />}</span>}
          <span className="wp-name">{g.name}</span><span className="wp-badge" role="img" aria-label={badgeTip(g.kind, g.items.length)} title={badgeTip(g.kind, g.items.length)}>{g.items.length.toLocaleString()}</span><Icon name={on ? "ui-down" : "ui-right"} className="wp-chev" size="0.9rem" /></button>
        {on && (() => {
          // a long environmental category reads in topics (Temperature, Salinity, Oxygen …), each keeping the list's order
          const topics = tab !== "category" || g.items.length <= 8 ? []
            : g.kind === "water" ? TOPIC_SHOW.map((t) => [t, g.items.filter((it) => topicOf(it) === t)] as const).filter(([, xs]) => xs.length)
            : BIO_SPLIT.has(g.cat) ? BIO_TOPIC_SHOW.map((t) => [t, g.items.filter((it) => bioTopicOf(it) === t)] as const).filter(([, xs]) => xs.length) : [];
          if (topics.length > 1) return <div className="wp-items">{topics.map(([t, xs]) => <Fragment key={t}><div className="wp-sub">{t}</div>{xs.map((it) => itemBtn(it))}</Fragment>)}</div>;
          return <div className="wp-items">{underHeads(g.items, (it) => headOf(it, tab === "category" ? g.name : undefined), [DATASET_HEADS[SIO_DS]]).slice(0, lim).map(({ item, head, sub }) => <Fragment key={`${item.key}|${item.inDs ?? ""}`}>
            {head && <div className="wp-method">{head.startsWith("eDNA") ? <><span className="wp-asis">eDNA</span>{unbroken(head).slice(4)}</> : unbroken(head)}</div>}{sub && <div className="wp-sub">{sub}</div>}{itemBtn(item)}</Fragment>)}
            {g.items.length > lim && <button type="button" className="wp-more" onClick={() => setAll(g.id)}>Show all {g.items.length.toLocaleString()}</button>}</div>;
        })()}
      </div>;
    })}</div></> : null;
  return <div className="wp" role="dialog" aria-label="What to look at" onKeyDown={(e) => { if (e.key === "Escape") p.onClose(); }}>
    <div className="wp-head"><span className="wp-title">What</span><button type="button" className="wp-cancel" onClick={p.onClose} title="Back to filters" aria-label="Back to filters"><Icon name="ui-arrow-left" size="1rem" />Filters</button></div>
    <div className="wp-find" data-tour="what-find">
      <label className="wp-search"><Icon name="ui-search" size="1rem" />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search species or measurements" aria-label="Search species or measurements" /></label>
      {!found && <div className="wp-tabs" role="tablist"><button type="button" role="tab" aria-selected={tab === "category"} className={tab === "category" ? "on" : ""} onClick={() => { setTab("category"); setOpen(null); }}>By category</button>
        <button type="button" role="tab" aria-selected={tab === "dataset"} className={tab === "dataset" ? "on" : ""} onClick={() => { setTab("dataset"); setOpen(null); }}>By dataset</button></div>}
      {found && sortRow}
    </div>
    {p.loading && <div className="hint">{p.loading}</div>}
    {found ? <div className="wp-list">
      {found.slice(0, CAP).map((it) => itemBtn(it, tab === "category" ? plainCat(splitCategory(catOf(it), it.groups?.class ?? "", it.label) ?? catOf(it)) : undefined, true))}
      {!found.length && <div className="hint wp-none">Nothing matches “{q}”.</div>}
      {found.length > CAP && <div className="hint wp-none">{found.length.toLocaleString()} matches — type more to narrow.</div>}
    </div> : <div className="wp-groups" data-tour="what-list">
      {section("Environmental", sections.water, true)}{section("Biological", sections.life, !sections.water.length)}
    </div>}
  </div>;
}


// ── a small dropdown: a button naming the current choice, and a plain list under it (the browser's own select popup cannot be styled)
export function StatPick(p: { value: string; options: [string, string][]; onChange: (k: string) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLSpanElement>(null);
  const idx = Math.max(0, p.options.findIndex(([k]) => k === p.value));
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { const t = e.target as HTMLElement; if (!box.current?.contains(t) && !t.closest?.(".driver-popover")) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useEffect(() => { // the guided tour opens and closes it
    const on = (e: Event) => { setHi(idx); setOpen(!!(e as CustomEvent).detail); };
    window.addEventListener("cc-statpick", on); return () => window.removeEventListener("cc-statpick", on);
  }, [idx]);
  const pick = (k: string) => { p.onChange(k); setOpen(false); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { if (open) e.stopPropagation(); setOpen(false); return; } // closes the list, not the panel it sits in
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!open) { setHi(idx); setOpen(true); } else setHi((h) => (h + (e.key === "ArrowDown" ? 1 : p.options.length - 1)) % p.options.length); }
    else if ((e.key === "Enter" || e.key === " ") && open) { e.preventDefault(); pick(p.options[hi][0]); }
  };
  return <span className="sp" ref={box} onKeyDown={onKey}>
    <button type="button" className="sp-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={p.label} onClick={() => { setHi(idx); setOpen(!open); }}>{p.options[idx]?.[1]}<Icon name="ui-down" size="0.9rem" /></button>
    {open && <ul className="sp-list" role="listbox" aria-label={p.label}>{p.options.map(([k, v], i) => <li key={k} role="option" aria-selected={k === p.value} className={i === hi ? "hi" : ""} onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(k); }}><span className="ck">✓</span>{v}</li>)}</ul>}
  </span>;
}
