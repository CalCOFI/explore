// the one searchable combobox behind organism, variable and cruise (plan D13): WAI-ARIA combobox +
// listbox, every row carrying its count as a log-scaled bar (so most/least is visible in any order) and
// its dataset colour dots. It OPENS on the Browse tree (U7c): every category folded to one row with its
// icon and counts, the selected item's category open to just that item + "… N more", so the whole
// holding is one screen and the rest of a category is a click; typing searches within the tree. The
// Search tab is the flat list — sort (A–Z · most observations · most recent), group (none · category ·
// dataset · class), a letter strip on A–Z — for when the name is known. Hand-rolled (no styled
// dependency); `?native=1` keeps a plain <select> behind it for a release.
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";
import { useAnchor } from "./ui";
import { compareNames, sortItems } from "./pickersort";

export interface PickerItem {
  key: string;
  year0?: number | null;            // first year (Browse shows the span)
  label: string;                    // organism: common name (or scientific) · variable: description · cruise: key
  sub?: string;                     // organism: scientific name · variable: units · cruise: dates + stations
  right?: string;                   // shown at the right end of the label line (a cruise's ship)
  subItalic?: boolean;
  sci?: boolean;                    // the label itself is a scientific name shown in italics (names.ts SCIENTIFIC_ONLY_DATASETS)
  n: number;                        // the bar (observations; stations for a section's cruises)
  order?: number;                   // a fixed place in the list, ahead of the rest of its group (pooled phytoplankton)
  heading?: string;                 // a subheader over this row and the pinned ones after it that share it
  year?: number | null;             // "most recent" sort key
  datasets?: string[];              // colour dots
  dsN?: Record<string, number>;     // observations per dataset (the "Also in" counts)
  inDs?: string;                    // the lean picker: the dataset this copy of the row is listed under (By dataset; a method category)
  alsoIn?: { category: string; dataset: string }[]; // method categories (eDNA) that list this row besides its own
  groups?: Record<string, string>;  // group key -> value (category · dataset · class)
  search?: string;                  // extra searchable text
  family?: string | null;           // a second home in the Browse tree, beside its category: "Derived (hydrographic)" (castgrain.ts)
  badge?: string;                   // a word on the row: "derived"
  badgeWarn?: boolean;              // the word is a caution, in the brand's warn colour: "preliminary" on a cruise (stage.ts)
  tip?: string;                     // the hover: a derived variable's definition, from the registry
  unnamed?: boolean;                // a bare dataset-local code with no name in the source: listed after the named ones
  noCount?: boolean;                // `n` only places the row: no count is shown (the phytoplankton group totals)
  desc?: string;                    // the registry's description, shown under the name in the lean What picker
  variants?: { key: string; datasets: string[] }[];  // a folded row's measurement keys by dataset (one per distinct dataset set) — the station app's "choose a dataset"
  alt?: string[];                   // other measurement keys folded into this row (sensor / correction / unit variants; names.ts)
}
export type SortKey = "az" | "n" | "recent" | "old" | "ship";
export interface GroupOpt { key: string; label: string; icon?: (v: string) => IconName | undefined; rank?: (v: string) => number; short?: (v: string) => string }

const fmtN = (v: number) => v.toLocaleString();
const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** the sort key of a display name: case-, accent- and article-insensitive (the station app's sortKey) */
export const sortKey = (s: string | null | undefined) => norm(s).replace(/^(the|a|an)\s+/, "").replace(/^[^a-z0-9]+/, "");
const PLAIN_SORT: Record<SortKey, string> = { az: "A to Z", n: "Most data", recent: "Newest", old: "Oldest", ship: "Ship" };
const SORT_LABEL: Record<SortKey, [string, IconName]> = { az: ["A–Z", "ui-sort-az"], n: ["most observations", "ui-sort-n"], recent: ["most recent", "ui-sort-recent"], old: ["oldest", "ui-sort-recent"], ship: ["ship", "ui-sort-az"] };

function remember<T>(id: string, k: string, v: T | undefined): T | undefined {
  const key = `explore.picker.${id}.${k}`;
  try { if (v === undefined) { const s = localStorage.getItem(key); return s == null ? undefined : (JSON.parse(s) as T); } localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ }
  return v;
}

export function Picker(p: {
  id: string; label: string; hint?: string; value: string; items: PickerItem[]; onChange: (key: string) => void;
  plain?: string; // a calm list: no bars, no sort buttons — "N <plain>" and one sort link (the cruise picker)
  sorts?: SortKey[]; defaultSort?: SortKey; groups?: GroupOpt[]; defaultGroup?: string; countLabel?: string; placeholder?: string;
  dsColor?: (dk: string) => string; dsShort?: (dk: string) => string; loading?: string | null; letters?: boolean; native?: boolean; "data-tour"?: string;
  sheet?: boolean; // phone: the popover fills the viewport
  browse?: boolean; // the Browse tab (D14): the whole holding by category or by dataset, click -> select
  variant?: "chip"; // the title sentence's chip: the same popover under a chip-shaped trigger, no label
  openSignal?: number; // bump to open the popover from outside (a welcome door)
  onHover?: (key: string | null) => void; // the row under the pointer (null when it leaves the list or the list closes)
}) {
  const sorts = p.sorts ?? ["az", "n", "recent"];
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSortRaw] = useState<SortKey>(() => { const s = remember<SortKey>(p.id, "sort", undefined); return s && sorts.includes(s) ? s : (p.defaultSort ?? sorts[0]); });
  const [group, setGroupRaw] = useState<string>(() => remember<string>(p.id, "group", undefined) ?? p.defaultGroup ?? "none");
  const [active, setActive] = useState(0);
  const [tab, setTab] = useState<"search" | "browse">(p.browse ? "browse" : "search"); // per open, never remembered: the tree is always the opening view
  const [browseBy, setBrowseByRaw] = useState<"category" | "dataset">(() => (remember<"category" | "dataset">(p.id, "browse", undefined) ?? "category"));
  // a group is closed (absent), open to the selected item alone ("sel", with a "… N more" row) or open to all its items ("all")
  const [openGroups, setOpenGroups] = useState<Record<string, "sel" | "all">>({});
  // by category an item lists under its category — and, when it has a family, under the family too, family FIRST so the
  // tree opens on it (a derived variable is found with the other derived ones, and still where its science puts it)
  const groupKeysOf = (it: PickerItem, by: "category" | "dataset") => (by === "category" ? [...(it.family ? [it.family] : []), it.groups?.category ?? "Other"] : (it.datasets?.length ? it.datasets : ["—"]));
  // the home state of the tree: the selected item's category (its first dataset, by dataset) open to that item
  const homeGroups = (by: "category" | "dataset"): Record<string, "sel" | "all"> => { const it = p.items.find((x) => x.key === p.value); return it ? { [groupKeysOf(it, by)[0]]: "sel" } : {}; };
  const setBrowseBy = (b: "category" | "dataset") => { setBrowseByRaw(b); remember(p.id, "browse", b); setOpenGroups(homeGroups(b)); };
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) p.onHover?.(null); }, [open]);
  // a plain list (the cruise lists) hangs from its box inside the panel — absolutely placed, so it scrolls with the panel in the
  // same frame, joined to the box's bottom edge and never wider than it; the other pickers float (fixed) beside a rail or a card
  const anchored = !!p.plain && !p.sheet && p.variant !== "chip";
  const box = useAnchor(open && !p.sheet && !anchored, btn, p.browse ? 400 : 300, 560, pop); // the tree needs the width for a category name + span + bar
  const setSort = (s: SortKey) => { setSortRaw(s); remember(p.id, "sort", s); };
  const setGroup = (g: string) => { setGroupRaw(g); remember(p.id, "group", g); };
  const selected = p.items.find((it) => it.key === p.value);
  const maxN = useMemo(() => Math.max(1, ...p.items.map((it) => it.n)), [p.items]);
  const groupOpt = p.groups?.find((g) => g.key === group) ?? null;

  const toks = useMemo(() => norm(q).split(/\s+/).filter(Boolean), [q]);
  const hay = (it: PickerItem) => norm(`${it.label} ${it.sub ?? ""} ${it.search ?? ""} ${it.key}`);
  const matches = (it: PickerItem) => { const h = hay(it); return toks.every((t) => h.includes(t)); };
  // filter → sort → group
  const sections = useMemo(() => {
    let vis = toks.length ? p.items.filter(matches) : p.items.slice();
    const cmp = sort === "az" ? (a: PickerItem, b: PickerItem) => sortKey(a.label).localeCompare(sortKey(b.label)) || a.key.localeCompare(b.key)
      : sort === "n" ? (a: PickerItem, b: PickerItem) => b.n - a.n || sortKey(a.label).localeCompare(sortKey(b.label))
      : sort === "old" ? (a: PickerItem, b: PickerItem) => (a.year ?? 9999) - (b.year ?? 9999) || a.key.localeCompare(b.key)
      // the ship: the first part of the cruise's second line ("Reuben Lasker · Jan 7–25 · …"), then newest first
      : sort === "ship" ? (a: PickerItem, b: PickerItem) => (a.right ?? "").localeCompare(b.right ?? "") || b.key.localeCompare(a.key)
      : (a: PickerItem, b: PickerItem) => (b.year ?? -1) - (a.year ?? -1) || b.key.localeCompare(a.key);
    vis.sort(cmp);
    if (!groupOpt) return [{ title: null as string | null, icon: undefined as IconName | undefined, items: vis, n: vis.reduce((a, it) => a + it.n, 0) }];
    const by = new Map<string, PickerItem[]>();
    for (const it of vis) { const g = it.groups?.[group] ?? "—"; (by.get(g) ?? by.set(g, []).get(g)!).push(it); }
    return [...by.entries()].sort((a, b) => (groupOpt.rank ? groupOpt.rank(a[0]) - groupOpt.rank(b[0]) : 0) || sortKey(a[0]).localeCompare(sortKey(b[0])))
      .map(([g, items]) => ({ title: groupOpt.short ? groupOpt.short(g) : g, icon: groupOpt.icon?.(g), items, n: items.reduce((a, it) => a + it.n, 0) }));
  }, [p.items, q, sort, group, groupOpt]);
  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  const letters = useMemo(() => {
    if (!p.letters || groupOpt || sort !== "az" || q) return null;
    const ls = new Set(flat.map((it) => sortKey(it.label)[0]?.toUpperCase() ?? "#"));
    return "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((l) => ({ l, on: ls.has(l) }));
  }, [flat, groupOpt, sort, q, p.letters]);

  // open: focus the search, land on the current value
  useEffect(() => {
    if (!open) return;
    setQ("");
    const i = Math.max(0, flat.findIndex((it) => it.key === p.value));
    setActive(i);
    requestAnimationFrame(() => { input.current?.focus(); scrollTo(i, "center"); });
    setTab(p.browse ? "browse" : "search"); setOpenGroups(homeGroups(browseBy));
    const off = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);
  useEffect(() => { setActive(0); }, [q, sort, group]);
  useEffect(() => { if (p.openSignal) setOpen(true); }, [p.openSignal]);
  // scroll the list only (scrollIntoView would also scroll the rail the picker sits in)
  const scrollTo = (i: number, block: "nearest" | "center" | "start" = "nearest") => {
    const ul = list.current, el = ul?.querySelector<HTMLElement>(`[data-i="${i}"]`); if (!ul || !el) return;
    const top = el.getBoundingClientRect().top - ul.getBoundingClientRect().top + ul.scrollTop, h = el.offsetHeight, H = ul.clientHeight, head = 26;
    if (block === "center") ul.scrollTop = top - H / 2 + h / 2;
    else if (block === "start") ul.scrollTop = top - head;
    else if (top - head < ul.scrollTop) ul.scrollTop = top - head;
    else if (top + h > ul.scrollTop + H) ul.scrollTop = top + h - H;
  };
  useEffect(() => { if (open) scrollTo(active); }, [active]);
  const choose = (it: PickerItem) => { setOpen(false); if (it.key !== p.value) p.onChange(it.key); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(flat.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(flat.length - 1); }
    else if (e.key === "PageDown") { e.preventDefault(); setActive((a) => Math.min(flat.length - 1, a + 10)); }
    else if (e.key === "PageUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 10)); }
    else if (e.key === "Enter") { e.preventDefault(); if (flat[active]) choose(flat[active]); }
    else if (e.key === "Escape" || e.key === "Tab") { setOpen(false); }
  };
  // in the tree: Enter takes the first item in view (the search's first match, else the selected one), Esc / Tab close
  const onKeyTree = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); const first = treeFirst(); if (first) choose(first); }
    else if (e.key === "Escape" || e.key === "Tab") setOpen(false);
  };
  const jump = (l: string) => { const i = flat.findIndex((it) => (sortKey(it.label)[0]?.toUpperCase() ?? "#") === l); if (i >= 0) { setActive(i); scrollTo(i, "start"); } };
  const listId = `${p.id}-list`;
  // Browse (D14): the tree with counts, year spans and dataset dots; by category (an item under its category) or by
  // dataset (an item in two datasets lists under both, with per-dataset counts when the item carries them)
  const browseGroups = useMemo(() => {
    if (!p.browse) return [];
    const by = new Map<string, PickerItem[]>();
    for (const it of p.items) {
      for (const g of groupKeysOf(it, browseBy)) (by.get(g) ?? by.set(g, []).get(g)!).push(it);
    }
    const opt = p.groups?.find((g) => g.key === browseBy);
    return [...by.entries()].sort((a, b) => (opt?.rank ? opt.rank(a[0]) - opt.rank(b[0]) : 0) || sortKey(opt?.short ? opt.short(a[0]) : a[0]).localeCompare(sortKey(opt?.short ? opt.short(b[0]) : b[0])))
      .map(([g, items]) => { const ys = items.map((i) => i.year0).filter((y): y is number => y != null), ye = items.map((i) => i.year).filter((y): y is number => y != null);
        // the tree follows the list's Sort (A–Z by default, most observations, most recent) inside each group
        const sorted = sort === "n" || sort === "az" ? sortItems(items, sort) : items.slice().sort((a, b) => (sort === "old" ? (a.year ?? 9999) - (b.year ?? 9999) : (b.year ?? -1) - (a.year ?? -1)) || compareNames(a.label, b.label));
        return { key: g, title: opt?.short ? opt.short(g) : g, icon: opt?.icon?.(g), items: sorted, n: items.reduce((a, it) => a + it.n, 0), y0: ys.length ? Math.min(...ys) : null, y1: ye.length ? Math.max(...ye) : null, ds: [...new Set(items.flatMap((i) => i.datasets ?? []))] }; });
  }, [p.items, p.browse, browseBy, p.groups, sort]);
  // what each group shows: filtered to the search when typing (every matching group open), else by its open state
  const treeRows = useMemo(() => browseGroups.map((g) => {
    const items = toks.length ? g.items.filter(matches) : g.items;
    const mode: "sel" | "all" | null = toks.length ? (items.length ? "all" : null) : (openGroups[g.key] ?? null);
    const shown = mode === "all" ? items : mode === "sel" ? items.filter((it) => it.key === p.value) : [];
    return { g, items, mode, shown, more: mode === "sel" ? items.length - shown.length : 0, hidden: toks.length > 0 && !items.length };
  }), [browseGroups, toks, openGroups, p.value]);
  const treeFirst = () => treeRows.find((r) => r.shown.length)?.shown[0] ?? null;
  const treeMatches = treeRows.reduce((a, r) => a + r.items.length, 0);
  // a header click: closed → all · open to the selected item → all · all → closed
  const toggleGroup = (k: string) => setOpenGroups((o) => { const n = { ...o }; if (o[k] === "all") delete n[k]; else n[k] = "all"; return n; });
  const span = (y0: number | null | undefined, y1: number | null | undefined) => (y0 != null && y1 != null ? (y0 === y1 ? String(y0) : `${y0}–${y1}`) : y1 != null ? String(y1) : "");
  const dot = (dk: string) => <i key={dk} className="dot" style={{ background: p.dsColor?.(dk) ?? "var(--muted)" }} title={p.dsShort?.(dk) ?? dk} />;

  if (p.native) return (
    <label className="f picker-native" data-tour={p["data-tour"]}>{p.label}{p.hint && <span className="hint"> {p.hint}</span>}
      <select value={p.value} onChange={(e) => p.onChange(e.target.value)}>
        {!selected && <option value={p.value}>{p.value}</option>}
        {flat.map((it) => <option key={it.key} value={it.key}>{it.label}{it.sub ? ` — ${it.sub}` : ""} ({fmtN(it.n)})</option>)}
      </select></label>);

  let idx = 0;
  const chip = p.variant === "chip";
  return (
    <div ref={root} className={`picker${open ? " open" : ""}${p.sheet ? " fullscreen" : ""}${chip ? " picker-chip" : ""}${anchored ? " anchored" : ""}`} data-tour={p["data-tour"]}>
      {!chip && <label className="f" htmlFor={`${p.id}-btn`}>{p.label}{p.hint && <span className="hint"> {p.hint}</span>}</label>}
      <button ref={btn} id={`${p.id}-btn`} type="button" className={chip ? `sc${open ? " open" : ""}` : "picker-btn"} aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)} title={selected ? (selected.tip ?? `${selected.label}${selected.sub ? ` — ${selected.sub}` : ""}`) : p.value}>
        {selected?.datasets?.length ? <span className="dots">{selected.datasets.map(dot)}</span> : null}
        {chip ? <span className="sc-val">{selected?.label ?? (p.loading ?? p.value)}</span>
          : <span className="picker-val"><span className={selected?.sci ? "sci" : undefined}>{selected?.label ?? (p.loading ?? p.value)}</span>{(selected?.sub || selected?.badge) && <small className={selected.subItalic ? "i" : ""}>{selected.badge && <i className={`badge${selected.badgeWarn ? " warn" : ""}`}>{selected.badge}</i>}{selected.sub}</small>}</span>}
        <Icon name="ui-down" className={chip ? "car" : undefined} />
      </button>
      {open && <div ref={pop} onMouseLeave={() => p.onHover?.(null)} className={`picker-pop${p.plain ? " plain" : ""}`} role="dialog" aria-label={p.label} style={p.sheet || anchored ? undefined : box ?? { visibility: "hidden" }}>
        <div className="picker-head">
          {p.browse && <div className="picker-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "search"} className={tab === "search" ? "on" : ""} onClick={() => setTab("search")}><Icon name="ui-search" /> Search</button>
            <button type="button" role="tab" aria-selected={tab === "browse"} className={tab === "browse" ? "on" : ""} onClick={() => setTab("browse")} data-tour="browse"><Icon name="ui-layers" /> Browse</button>
            {tab === "browse" && <span className="seg" role="group" aria-label="browse by"><button type="button" className={browseBy === "category" ? "on" : ""} onClick={() => setBrowseBy("category")}>by category</button><button type="button" className={browseBy === "dataset" ? "on" : ""} onClick={() => setBrowseBy("dataset")}>by dataset</button></span>}
            {p.sheet && <button type="button" className="cc-icon-button" aria-label="Close" onClick={() => setOpen(false)} style={{ marginLeft: "auto" }}><Icon name="ui-close" size="1.25rem" /></button>}
          </div>}
          <div className="picker-search">
            <Icon name="ui-search" />
            <input ref={input} type="search" role="combobox" aria-autocomplete="list" aria-controls={listId} aria-expanded={open} aria-activedescendant={tab === "search" && flat[active] ? `${p.id}-opt-${active}` : undefined}
              value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={tab === "browse" ? onKeyTree : onKey} placeholder={p.placeholder ?? "search…"} autoComplete="off" spellCheck={false} />
            {p.sheet && !p.browse && <button type="button" className="cc-icon-button" aria-label="Close" onClick={() => setOpen(false)}><Icon name="ui-close" size="1.25rem" /></button>}
          </div>
          {tab === "browse" ? <div className="row picker-tools">
            {sorts.length > 1 && <span className="seg" role="group" aria-label="sort">
              {sorts.map((s) => <button key={s} type="button" className={sort === s ? "on" : ""} title={`sort: ${SORT_LABEL[s][0]}`} aria-label={`sort: ${SORT_LABEL[s][0]}`} aria-pressed={sort === s} onClick={() => setSort(s)}><Icon name={SORT_LABEL[s][1]} /></button>)}
            </span>}
            <span className="hint picker-count">{toks.length ? `${fmtN(treeMatches)} of ${fmtN(p.items.length)}` : `${fmtN(p.items.length)} in ${fmtN(browseGroups.length)} ${browseBy === "category" ? "categories" : "datasets"}`} · {p.countLabel ?? "observations"}, log scale</span></div> : <>
          {p.plain ? <div className="picker-bar"><span>{fmtN(flat.length)}{flat.length !== p.items.length ? ` of ${fmtN(p.items.length)}` : ""} {p.plain}</span>
            {/* every order in view, the current one in dark text: no hidden cycling through one link */}
            {/* the order, short: one date link that flips Newest ↓ / Oldest ↑, then any other order (Ship) — the current one dark */}
            {sorts.length > 1 && <span className="pb-sorts" role="group" aria-label="order">
              {sorts.includes("recent") && <button type="button" className={`linkish${sort === "recent" || sort === "old" ? " on" : ""}`} aria-pressed={sort === "recent" || sort === "old"} title="by date — click again to flip"
                onClick={() => setSort(sort === "recent" && sorts.includes("old") ? "old" : "recent")}>{sort === "old" ? "Oldest ↑" : "Newest ↓"}</button>}
              {sorts.filter((s) => s !== "recent" && s !== "old").map((s) => <button key={s} type="button" className={`linkish${sort === s ? " on" : ""}`} aria-pressed={sort === s} onClick={() => setSort(s)}>{PLAIN_SORT[s]}</button>)}
            </span>}</div> : <div className="row picker-tools">
            <span className="seg" role="group" aria-label="sort">
              {sorts.map((s) => <button key={s} type="button" className={sort === s ? "on" : ""} title={`sort: ${SORT_LABEL[s][0]}`} aria-pressed={sort === s} onClick={() => setSort(s)}><Icon name={SORT_LABEL[s][1]} /></button>)}
            </span>
            {p.groups?.length ? <label className="row hint">group<select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="group by">
              <option value="none">none</option>{p.groups.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}</select></label> : null}
            <span className="hint picker-count">{fmtN(flat.length)} of {fmtN(p.items.length)} · {p.countLabel ?? "observations"}, log scale</span>
          </div>}
          {letters && <div className="letters" aria-label="jump to letter">{letters.map(({ l, on }) => <button key={l} type="button" disabled={!on} onClick={() => jump(l)}>{l}</button>)}</div>}
          </>}
        </div>
        {tab === "browse" ? <ul className="browse" role="tree" aria-label={`${p.label} by ${browseBy}`}>
          {p.loading && !p.items.length && <li className="hint pad">{p.loading}</li>}
          {toks.length > 0 && !treeMatches && <li className="hint pad">no match for “{q}”</li>}
          {treeRows.map(({ g, items, mode, shown, more, hidden }) => { if (hidden) return null; const on = mode != null; return (
            <li key={g.key} role="treeitem" aria-expanded={on} className={`browse-group${on ? " open" : ""}${mode === "sel" ? " partial" : ""}`}>
              <div className="browse-row" onClick={() => toggleGroup(g.key)} title={mode === "all" ? "fold" : mode === "sel" ? `show all ${fmtN(items.length)}` : "expand"}>
                <Icon name={on ? "ui-down" : "ui-right"} className="chev" />{g.icon && <Icon name={g.icon} className="gicon" />}
                <span className="lab">{g.title}<small title={`${fmtN(g.items.length)} ${g.items.length === 1 ? "item" : "items"} listed (a count of what is listed, not of ${p.countLabel ?? "observations"})`}>{toks.length ? `${fmtN(items.length)} of ${fmtN(g.items.length)}` : `${fmtN(g.items.length)} ${g.items.length === 1 ? "item" : "items"}`}{span(g.y0, g.y1) ? ` · ${span(g.y0, g.y1)}` : ""}</small></span>
                <span className="dots">{g.ds.slice(0, 6).map(dot)}</span>
                <span className="cnt" title={`${fmtN(g.n)} ${p.countLabel ?? "observations"}`}><span className="bar" style={{ width: `${Math.max(1, Math.round(44 * Math.log10(g.n + 1) / Math.log10(Math.max(1, ...browseGroups.map((x) => x.n)) + 1)))}px` }} /><span>{fmtN(g.n)}</span></span>
              </div>
              {on && <ul role="group">{shown.map((it) => <li key={it.key} role="treeitem" className={`browse-item${it.key === p.value ? " sel" : ""}`} onClick={() => choose(it)} title={it.tip} data-key={it.key}>
                <span className="dots">{(it.datasets ?? []).map(dot)}</span>
                <span className="lab">{it.right ? <span className="lab-line"><span className={it.sci ? "sci" : undefined}>{it.label}</span><span className="lab-rt">{it.right}</span></span> : <span className={it.sci ? "sci" : undefined}>{it.label}</span>}{(it.sub || it.badge) && <small className={it.subItalic ? "i" : ""}>{it.badge && <i className={`badge${it.badgeWarn ? " warn" : ""}`}>{it.badge}</i>}{it.sub}</small>}</span>
                <span className="hint span">{span(it.year0, it.year)}</span>
                <span className="cnt" title={`${fmtN(it.n)} ${p.countLabel ?? "observations"}`}><span className="bar" style={{ width: `${Math.max(1, Math.round(44 * Math.log10(it.n + 1) / Math.log10(maxN + 1)))}px` }} /><span>{fmtN(it.n)}</span></span>
              </li>)}
              {more > 0 && <li role="treeitem" className="browse-item more" onClick={() => setOpenGroups((o) => ({ ...o, [g.key]: "all" }))} title={`the other ${fmtN(more)} in ${g.title}`}>
                <span className="dots" /><span className="lab">… {fmtN(more)} more in {g.title}</span><span /><span className="cnt"><Icon name="ui-down" /></span>
              </li>}</ul>}
            </li>); })}
        </ul> : <ul ref={list} id={listId} role="listbox" aria-label={p.label}>
          {p.loading && !p.items.length && <li className="hint pad">{p.loading}</li>}
          {!p.loading && !flat.length && <li className="hint pad">no match for “{q}”</li>}
          {sections.map((s, si) => <li key={si} role="presentation" className="picker-section">
            {s.title != null && <div className="picker-group" role="presentation">{s.icon && <Icon name={s.icon} />}<span>{s.title}</span><span className="hint">{fmtN(s.items.length)} · {fmtN(s.n)}</span></div>}
            <ul role="group" aria-label={s.title ?? undefined}>
              {s.items.map((it) => { const i = idx++; const on = it.key === p.value; return (
                <li key={it.key} id={`${p.id}-opt-${i}`} data-i={i} role="option" aria-selected={on} className={`${i === active ? "active" : ""}${on ? " sel" : ""}`} title={it.tip}
                  onMouseMove={() => { if (i !== active) setActive(i); }} onMouseEnter={() => p.onHover?.(it.key)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(it)}>
                  <span className="dots">{(it.datasets ?? []).map(dot)}</span>
                  <span className="lab">{it.right ? <span className="lab-line"><span className={it.sci ? "sci" : undefined}>{it.label}</span><span className="lab-rt">{it.right}</span></span> : <span className={it.sci ? "sci" : undefined}>{it.label}</span>}{(it.sub || it.badge) && <small className={it.subItalic ? "i" : ""}>{it.badge && <i className={`badge${it.badgeWarn ? " warn" : ""}`}>{it.badge}</i>}{it.sub}</small>}</span>
                  <span className="cnt" title={`${fmtN(it.n)} ${p.countLabel ?? "observations"}`}><span className="bar" style={{ width: `${Math.max(1, Math.round(44 * Math.log10(it.n + 1) / Math.log10(maxN + 1)))}px` }} /><span>{fmtN(it.n)}</span></span>
                </li>); })}
            </ul>
          </li>)}
        </ul>}
      </div>}
    </div>
  );
}
