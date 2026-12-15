// the title sentence (the light layout, 2026-09-06): what the map shows, in plain words, with the colour scale
// beside it — "Pacific sardine (pilchard) larvae, the mean per 10 m² of sea surface at each station, all years ·
// all seasons." Its ▾ opens the same pickers the Select panel holds, in sentence form: every part becomes a chip
// whose popover is the panel's own control (the organism tree, the cruise list, the stage and statistic menus),
// so the two surfaces cannot disagree. One control surface at a time: opening the sentence folds the panel.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { IconButton, Menu, NumInput, YearRange, useAnchor, type MenuItem } from "./ui";
import { coversData, yearsInData, yearsNote } from "./ranges";
import { shownName } from "./spatial_registry";
import { Picker, type PickerItem, type GroupOpt } from "./picker";
import { CLIM_MIN_CRUISES, SEASON_CODE, SEASON_WORD, baselineWord, cruiseMonth, type ClimBase } from "./anomaly";
import { DEN_LABEL, DEN_HOW, LENSES, LENS_SHORT, LENS_DESC, LENS_ICON, RES_KM, effectiveRes, STAT_WORD, STAT_LABEL, YEAR_OPEN, INTERPS, INTERP_LABEL, INTERP_WORD, INTERP_HOW, SURFACES, SURFACE_LABEL, SURFACE_WORD, GRAIN_LABEL, GRAIN_HOW, type Sel, type Den, type Stat, type Lens, type Grain } from "./state";

const fmtN = (v: number) => v.toLocaleString();
// the season filter in words: 1 = DJF … 4 = SON since release v2026.11 (the season of the cruise, by its median cast
// month). These were the calendar quarters until then, and the sentence went on saying "Apr–Jun" for MAM.
export const Q_LABEL = SEASON_WORD;

export interface SentenceCtx {
  minHex?: number;            // the finest hexagon on offer (state.ts finestRes)
  sel: Sel; setSel: (patch: Partial<Sel>) => void; onLens: (l: Lens) => void;
  organismItems: PickerItem[]; organismGroups: GroupOpt[]; variableItems: PickerItem[]; variableGroups: GroupOpt[];
  sectionCruiseItems: PickerItem[]; cruiseItems: PickerItem[]; lines: number[];
  // the preliminary mark beside the cruise (stage.ts viewStage()): the provider's wording and, on hover, the release's own
  // value; null for a finished cruise, a view of more than one cruise, or a release whose sample_root carries no stage
  cruiseStage?: { label: string; title: string } | null; layerNames: string[]; regionName: string | null;
  // life stages ticked and added together (src/stages.ts): the stage chip opens these boxes and reads this label
  stageBoxes?: ReactNode; stageLabel?: string;
  detOnly?: boolean; // eDNA detections only: no statistic or denominator to pick
  found?: boolean; foundKey?: boolean; // eggs and larvae both ticked: found / not found; foundKey = the map shows just those two colours
  stages: [string | null, number][]; denRows: (d: Den) => number; defaultDen: (stage: string | null) => Den;
  areaText: string | null; // the Area filter's clause (src/area.ts areaWord), null = everywhere (explore#20)
  years: [number, number]; yearMax: number; dataYears?: [number, number] | null; yearsSampled?: boolean; hasDepthAxis: boolean; hasClim: boolean; climWindow: [number, number] | null;
  // the anomaly (anomaly.ts): a baseline exists for this variable; the one in force; whether the release carries the season
  anomAvail?: boolean; climBase?: ClimBase; seasonOk?: boolean | null;
  cruiseMonthOf?: (k: string | null | undefined) => number | null; // the cruise's month (its median cast month where the release carries it; App.tsx)
  onSources?: () => void;  // opens Data Sources & Attribution (every dataset: provider, licence, DOI, citation)
  sources?: { key: string; name: string; long?: string; url: string; raw?: boolean }[]; // the datasets actually plotted, each linked to its page
  // the other datasets that hold this pick (one shown at a time): the Source line offers them as a switch (Betty 2026-11-10)
  dsSwitch?: { dk: string; nm: string; st: string; go: (() => void) | null }[];
  datasetsInSlice: string[]; dsOn: (dk: string) => boolean; toggleDataset: (dk: string) => void; dsColor: (dk: string) => string; short: (dk: string) => string;
  subject: string; unit: string; subjectSci?: boolean;
  // a derived variable says so right after its name (castgrain.ts): the word, its hover (the registry's definition) and
  // the popover's parts — the definition, how it is computed, the dataset page that holds its methods
  derived?: DerivedNote | null;
  countWord?: string;         // what the count counts: "observations", or "casts" for a per-cast variable
  canRescale?: boolean;       // the map's colours can be fitted to the view (the Range menu): hexagons, stations, regions, the contour value surface
  scaleNote?: string | null;         // 'all years' | 'current view': which window the ramp was measured on (src/scale.ts); null for lenses that measure the screen
  domain: [string, string] | null;   // null: nothing is drawn, so there is no range to show (an empty section — App.tsx)
  bar: string; count: number; status: string; ready: boolean; seaFloor: boolean;
  countLabel?: string | null; // the count in words, when it is more than "N observations" ("1,204 samples · found in 31", App.tsx countText)
  countNote?: string | null;  // lean: a side note on the count (observations left out by the standardization), as its tooltip rather than a line of its own
  extra?: ReactNode;          // the boundary-layer legend rows, an empty result's note — under the sentence
  native: boolean; phone: boolean; loading: string | null; busy?: boolean;   // busy: a query is running — the title card shows a moving bar along its foot
  open: boolean; onToggle: () => void;
  lean?: boolean;             // the lean layout: a compact title (name · what it shows · scale · Details) and the filters as a second line
  band?: React.CSSProperties;  // the free band between the panels (left · right insets), set by the app
}

/** a chip that opens a small list (the statistic, the stage, the lens …): the shared Menu, chip-shaped */
export function ChipMenu(p: { label: ReactNode; items: MenuItem[]; title?: string; icon?: IconName; className?: string; "data-tour"?: string }) {
  return <Menu className={`sc-menu${p.className ? ` ${p.className}` : ""}`} label={p.label} items={p.items} icon={p.icon} title={p.title} data-tour={p["data-tour"]} />;
}
/** a chip that opens custom content (a year range, the seasons, the depth band, the dataset pills) */
export function ChipPop(p: { label: ReactNode; title?: string; icon?: IconName; width?: number; children: ReactNode; className?: string; closeOnPick?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const box = useAnchor(open, btn, p.width ?? 280, 360);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <span ref={ref} className={`sc-pop${p.className ? ` ${p.className}` : ""}`}>
      <button ref={btn} type="button" className={`sc${open ? " open" : ""}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)} title={p.title}>
        {p.icon && <Icon name={p.icon} />}{p.label}<Icon name="ui-down" className="car" size="0.9em" />
      </button>
      {open && <div className="menu-list sc-pop-body" role="dialog" style={box ?? undefined} onClick={p.closeOnPick ? (e) => { if ((e.target as HTMLElement).closest("button")) setOpen(false); } : undefined}>{p.children}</div>}
    </span>);
}

/** what the app says about a derived variable, wherever it names one (the sentence, the Controls panel) */
export interface DerivedNote { word: string; tip: string; label: string; grain: string; how: string | null; datasetName: string; datasetUrl: string }
/** the definition and its links, as a block: the sentence's chip opens it, the Controls panel shows the same parts in a line */
export function DerivedBody(p: { d: DerivedNote }) {
  return <div className="derived-pop">
    <p><b>{p.d.label}</b></p>
    <p>Derived, not measured — {p.d.grain}.</p>
    {p.d.how && <span className="how">{p.d.how}</span>}
    <a href={p.d.datasetUrl} target="_blank" rel="noopener">{p.d.datasetName}: methods ↗</a>
  </div>;
}

type Part = string | { key: string; text: ReactNode; control?: () => ReactNode; bold?: boolean; title?: string };

export function Sentence(c: SentenceCtx) {
  const { sel, setSel } = c;
  // a typed year snapped to the data's years: say why. Keyed to the pick and its years (as App.tsx's snapKey), so the
  // note never opens with another pick's popover
  const snapKey = [sel.taxon, sel.var, c.dataYears?.[0], c.dataYears?.[1]].join("|");
  const [snappedFor, setSnappedFor] = useState<string | null>(null);
  const snapped = snappedFor === snapKey;
  // lean: the title card is centred and can be dragged anywhere (grab any empty part of it; double-click it to re-centre)
  const card = useRef<HTMLDivElement>(null);
  const [off, setOff] = useState<{ x: number; y: number }>(() => {
    try { const j = JSON.parse(localStorage.getItem("explore.titlepos") || "null"); if (j && isFinite(j.x) && isFinite(j.y)) return j; } catch { /* no storage */ }
    return { x: 0, y: 0 };
  });
  const saveOff = (o: { x: number; y: number }) => { try { localStorage.setItem("explore.titlepos", JSON.stringify(o)); } catch { /* no storage */ } };
  const grab = (e: React.PointerEvent) => {
    const el = card.current, par = (el?.parentElement?.offsetParent ?? null) as HTMLElement | null; // the card sits in .sentence (a thin absolute strip): the limits are the map area around it
    if (!c.lean || c.open || !el || !par || (e.target as HTMLElement).closest("button, input, select, a, label, [role=button], [role=menu]")) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY, o0 = off, r0 = el.getBoundingClientRect(), pr = par.getBoundingClientRect();
    let cur = o0;
    const move = (ev: PointerEvent) => {
      const dx = Math.min(Math.max(ev.clientX - sx, pr.left + 4 - r0.left), pr.right - 4 - r0.right);
      const dy = Math.min(Math.max(ev.clientY - sy, pr.top + 4 - r0.top), pr.bottom - 4 - r0.bottom);
      cur = { x: o0.x + dx, y: o0.y + dy }; setOff(cur);
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); saveOff(cur); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const yearsSet = sel.years[0] !== 1949 || sel.years[1] !== YEAR_OPEN || !!sel.months;
  const pad = (m: number) => String(m).padStart(2, "0");
  const yearsWord = yearsSet ? (sel.months ? `${c.years[0]}-${pad(sel.months[0])} to ${c.years[1]}-${pad(sel.months[1])}` : `${c.years[0]}–${c.years[1]}`) : "all years";
  const seasonWord = sel.q?.length && sel.q.length < 4 ? sel.q.map((x) => Q_LABEL[x - 1]).join(", ") : "all seasons";
  const depthWord = `${sel.depth[0]}–${sel.depth[1]} m`;
  const nDs = c.datasetsInSlice.length;
  const climWord = c.climWindow ? `${c.climWindow[0]}–${c.climWindow[1]}` : "1993–2013";
  const cruiseLabel = (items: PickerItem[]) => items.find((i) => i.key === sel.cruise)?.label ?? sel.cruise ?? "…";
  const toggleQ = (x: number) => { const cur = sel.q ?? [1, 2, 3, 4]; const next = cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x].sort(); setSel({ q: next.length === 0 || next.length === 4 ? null : next }); };

  // ── the controls each chip opens: the panel's own pickers, chip-shaped ─────────────────────────
  const realmMenu = () => <ChipMenu label={sel.realm === "bio" ? "Biology" : "Environment"} icon={sel.realm === "bio" ? "realm-bio" : "realm-env"} title="one organism, or one ocean variable, at a time" items={[
    { label: "Biology", icon: "realm-bio", hint: "one organism from the net tows and censuses", selected: sel.realm === "bio", onSelect: () => setSel({ realm: "bio", datasets: null }) },
    { label: "Environment", icon: "realm-env", hint: "one variable from the bottle, CTD, carbonate and weather series", selected: sel.realm === "env", onSelect: () => setSel({ realm: "env", cruise: null, datasets: null }) }]} />;
  const subjectPicker = () => sel.realm === "bio"
    ? <Picker variant="chip" id="ts-organism" label="organism" value={sel.taxon} items={c.organismItems} onChange={(k) => setSel({ taxon: k, stage: null, den: null, cruise: null })} groups={c.organismGroups} letters browse placeholder="search species, genus, family…" dsColor={c.dsColor} dsShort={c.short} loading={c.organismItems.length ? null : c.loading} native={c.native} sheet={c.phone} />
    : <Picker variant="chip" id="ts-variable" label="variable" value={sel.var} items={c.variableItems} onChange={(k) => setSel({ var: k, cruise: null })} groups={c.variableGroups} defaultGroup="category" browse placeholder="search temperature, nitrate, chlorophyll…" dsColor={c.dsColor} dsShort={c.short} loading={c.variableItems.length ? null : "…"} native={c.native} sheet={c.phone} />;
  const stageMenu = () => c.stageBoxes ? <ChipPop label={c.stageLabel} title="life stage" width={280}>{c.stageBoxes}</ChipPop> : <ChipMenu label={sel.stage ?? "all life stages"} title="life stage" items={c.stages.map(([s, n]) => ({ label: s ?? "(none)", hint: `${fmtN(n)} observations`, selected: s === sel.stage, onSelect: () => setSel({ stage: s, den: c.defaultDen(s) }) }))} />;
  const statMenu = () => <ChipMenu label={STAT_WORD[sel.stat]} title="the summary statistic" items={(["mean", "med", "n"] as Stat[]).map((k) => ({ label: STAT_LABEL[k], selected: k === sel.stat, onSelect: () => setSel({ stat: k }) }))} />;
  const denMenu = () => <ChipMenu label={sel.den ? DEN_LABEL[sel.den] : "…"} title="how counts are standardized" items={(["per_10m2", "per_1000m3", "per_km2", "raw"] as Den[]).map((d) => ({ label: DEN_LABEL[d], hint: DEN_HOW[d], disabled: c.denRows(d) === 0, selected: d === sel.den, onSelect: () => setSel({ den: d }) }))} />;
  const lensMenu = (label: string) => <ChipMenu label={label} icon={LENS_ICON[sel.lens]} title="how the observations are gathered on the map" items={LENSES.map((l) => ({ label: LENS_SHORT[l], icon: LENS_ICON[l], hint: LENS_DESC[l], selected: l === sel.lens, onSelect: () => c.onLens(l) }))} />;
  const hexRes = effectiveRes(sel.res, c.minHex ?? 7); // the size in force: the chosen one, held to the finest on offer (state.ts)
  const resMenu = () => <ChipMenu label={RES_KM[hexRes]} title="hexagon size" items={[3, 4, 5, 6, 7].filter((r) => r <= (c.minHex ?? 7)).map((r) => ({ label: `${RES_KM[r]} across`, hint: `H3 resolution ${r}`, selected: r === hexRes, onSelect: () => setSel({ res: r }) }))} />;
  const interpMenu = () => <ChipMenu label={INTERP_WORD[sel.interp]} title="the interpolator" items={INTERPS.map((m) => ({ label: INTERP_LABEL[m], hint: INTERP_HOW[m], selected: m === sel.interp, onSelect: () => setSel({ interp: m }) }))} />;
  const surfaceMenu = () => <ChipMenu label={SURFACE_WORD[sel.surface] || "the statistic itself"} title="which surface is drawn" items={SURFACES.map((s) => ({ label: SURFACE_LABEL[s], disabled: s === "se" && sel.interp === "idw", selected: s === sel.surface, onSelect: () => setSel({ surface: s }) }))} />;
  const grainMenu = () => <ChipMenu label={sel.interp === "tps" ? "the station grid" : sel.grain === "site" ? "every site" : "the station grid"} title="the points the surface is fitted to" items={(["site", "station"] as Grain[]).map((g) => ({ label: GRAIN_LABEL[g], hint: GRAIN_HOW[g], disabled: g === "site" && sel.interp === "tps", selected: g === (sel.interp === "tps" ? "station" : sel.grain), onSelect: () => setSel({ grain: g }) }))} />;
  const layerMenu = () => <ChipMenu label={shownName(sel.layer)} title="the boundary layer" items={c.layerNames.map((n) => ({ label: shownName(n), selected: n === sel.layer, onSelect: () => setSel({ layer: n, region: null }) }))} />;
  const regionMenu = () => <ChipMenu label={c.regionName ?? ""} title="the selected region — click a polygon on the map to pick another" items={[{ label: "every region", hint: "clear the selection", onSelect: () => setSel({ region: null }) }]} />;
  const lineMenu = () => <ChipMenu label={String(sel.line)} title="the CalCOFI line" items={c.lines.map((l) => ({ label: `line ${l}`, selected: l === sel.line, onSelect: () => setSel({ line: l, cruise: null }) }))} />;
  const cruiseChip = (items: PickerItem[], id: string) => <Picker variant="chip" id={id} label="cruise" hint="newest first" value={sel.cruise ?? ""} items={items} onChange={(k) => setSel({ cruise: k })} sorts={["recent", "n"]} countLabel={id === "ts-section-cruise" ? "stations" : undefined} placeholder="search YYYY-MM-NODC…" loading={items.length ? null : "…"} native={c.native} sheet={c.phone} />;
  // the normal in words: on a section, the cruise's own month or quarter ("the 1993–2013 July normal"); on a map, each
  // cruise's ("the 1993–2013 cruise-month normal")
  const base: ClimBase = c.climBase ?? "month";
  const monthOf = c.cruiseMonthOf ?? cruiseMonth;
  const normalWord = (b: ClimBase) => sel.lens === "section" && monthOf(sel.cruise) != null ? `${climWord} ${baselineWord(b, monthOf(sel.cruise))} normal` : `${climWord} cruise-${b === "season" ? "season" : "month"} normal`;
  const anomWord = sel.anom ? `shown as the difference from the ${normalWord(base)}` : "shown as measured";
  const anomMenu = () => <ChipMenu label={anomWord} title={`a departure from the release's climatology: the station, the cruise's month (or season), ${sel.lens === "section" ? "this 10 m bin" : "each observation's own cell, before it is pooled"}, at least ${CLIM_MIN_CRUISES} cruises`} items={[
    { label: "as measured", selected: !sel.anom, onSelect: () => setSel({ anom: false }) },
    { label: `the difference from the ${normalWord("month")}`, hint: "red above normal, blue below; no baseline is blank, never 0", selected: sel.anom && base === "month", onSelect: () => setSel({ anom: true, base: "month" }) },
    { label: `the difference from the ${normalWord("season")}`, hint: c.seasonOk === false ? "this release's climatology has no seasonal baseline (calcofi4db 4.24.0+)" : "the cruise's season: Dec–Feb, Mar–May, Jun–Aug, Sep–Nov", disabled: c.seasonOk === false, selected: sel.anom && base === "season", onSelect: () => setSel({ anom: true, base: "season" }) }]} />;
  const yearsPop = () => <ChipPop label={yearsWord} icon="ui-years" title="the year range · or drag on the Years panel">
    <div className="row"><YearRange years={yearsInData(c.years, c.dataYears ?? null)} stored={c.years} first={c.dataYears?.[0] ?? 1949} last={c.dataYears?.[1] ?? c.yearMax} width={62} onSnap={(s) => setSnappedFor(s ? snapKey : null)}
      // the boxes read the window cut to the data's years; a window that takes in all of them is "all years", as on the slider (ranges.ts)
      onChange={(y) => setSel({ years: coversData(y, c.dataYears ?? [1949, c.yearMax]) ? [1949, YEAR_OPEN] : [y[0], y[1] >= c.yearMax ? YEAR_OPEN : y[1]], months: null })} /></div>
    {snapped && c.dataYears && <div className="hint snap-note" role="status"><Icon name="ui-about" /><span>{yearsNote(c.dataYears, c.yearsSampled)}</span></div>}
    <div className="row"><button type="button" className="pill act" onClick={() => { setSnappedFor(null); setSel({ years: [1949, YEAR_OPEN], months: null }); }}>all years</button><span className="hint">or drag on the Years panel{sel.months ? " · month edges from the brush" : ""}</span></div>
  </ChipPop>;
  const seasonPop = () => <ChipPop label={seasonWord} icon="ui-calendar" title="season: keep only these seasons (a cruise's season, by its median cast month)" width={240}>
    <span className="seg">{[1, 2, 3, 4].map((x) => <button key={x} type="button" className={!sel.q || sel.q.includes(x) ? "on" : ""} onClick={() => toggleQ(x)} title={Q_LABEL[x - 1]}>{SEASON_CODE[x - 1]}</button>)}</span>
    <div className="hint">{sel.q ? sel.q.map((x) => Q_LABEL[x - 1]).join(", ") : "every season"}</div>
  </ChipPop>;
  const depthPop = () => <ChipPop label={depthWord} icon="ui-tune" title="the depth band · or drag on the Depth panel">
    <div className="row"><NumInput value={sel.depth[0]} min={0} max={sel.depth[1] - 10} step={10} width={62} label="top of the depth band (m)" onCommit={(v) => setSel({ depth: [v, sel.depth[1]] })} />–<NumInput value={sel.depth[1]} min={sel.depth[0] + 10} max={6500} step={10} width={62} label="bottom of the depth band (m)" onCommit={(v) => setSel({ depth: [sel.depth[0], v] })} /> m</div>
    <div className="row"><button type="button" className="pill act" onClick={() => setSel({ depth: [0, 500] })}>0–500 m</button><span className="hint">or drag on the Depth panel</span></div>
  </ChipPop>;
  // one dataset at a time (never pooled): the chip names the one shown, the pop switches to another
  const shownDs = c.datasetsInSlice.find(c.dsOn);
  const dsLabel = nDs > 1 && shownDs ? `1 of ${nDs} datasets` : `${nDs} dataset${nDs === 1 ? "" : "s"}`;
  const datasetsPop = () => <ChipPop label={dsLabel} icon="ui-data" title="the dataset shown — click another to switch" width={300}>
    <div className="pills">{c.datasetsInSlice.map((dk) => <button key={dk} type="button" className={`pill act${c.dsOn(dk) ? "" : " off"}`} onClick={() => c.toggleDataset(dk)}><i className="dot" style={{ background: c.dsColor(dk) }} />{c.short(dk)}</button>)}</div>
  </ChipPop>;

  // ── the sentence, one grammar for both renderings ─────────────────────────────────────────────
  const parts: Part[] = [];
  const w = (s: string) => parts.push(s);
  const chip = (key: string, text: ReactNode, control?: () => ReactNode, bold = false, title?: string) => parts.push({ key, text, control, bold, title });
  // beside the cruise, when what the view draws of it is preliminary: a pill in the brand's warn state, in both renderings
  const stageMark = () => {
    if (!c.cruiseStage) return;
    const pill = <span className="pill warn" data-stage title={c.cruiseStage.title}>{c.cruiseStage.label}</span>;
    w(" "); chip("stage", pill, () => pill);
  };
  if (c.open) chip("realm", sel.realm === "bio" ? "Biology" : "Environment", realmMenu);
  chip("subject", c.subjectSci ? <span className="sci">{c.subject}</span> : c.subject, subjectPicker, true);
  // a derived variable: "(derived, one value per cast)" — the hover is its definition, the chip opens it with its dataset page
  const derived = sel.realm === "env" ? c.derived : null;
  if (derived) { w(" ("); chip("derived", derived.word, () => <ChipPop label={derived.word} icon="ui-about" title={derived.tip} width={340}><DerivedBody d={derived} /></ChipPop>, false, derived.tip); w(")"); }
  if (sel.realm === "bio") { w(" "); chip("stage", c.stageBoxes ? c.stageLabel ?? "" : sel.stage ?? "all life stages", stageMenu); }
  if (c.found) { w(", "); chip("stat", c.foundKey ? "where found" : "share of samples where found"); } // egg and larva ticked: no statistic to pick
  else if (c.detOnly) { w(", the "); chip("stat", "number of detections"); }
  else { w(", the "); chip("stat", STAT_WORD[sel.stat], statMenu); }
  if (sel.realm === "bio" && !c.found && !c.detOnly) { w(" "); chip("den", sel.den ? DEN_LABEL[sel.den] : "…", denMenu); }
  w(" ");
  if (sel.lens === "station") chip("lens", "at each station", () => lensMenu("at each station"));
  else if (sel.lens === "hex") { chip("lens", "in hexagons", () => lensMenu("in hexagons")); w(" of "); chip("res", RES_KM[hexRes], resMenu); w(" across"); }
  else if (sel.lens === "contour") { chip("lens", "as a contoured surface", () => lensMenu("as a contoured surface")); w(" by "); chip("interp", INTERP_WORD[sel.interp], interpMenu); w(" over "); chip("grain", sel.interp === "tps" ? "the station grid" : sel.grain === "site" ? "every site" : "the station grid", grainMenu); if (sel.surface !== "value" || c.open) { w(", showing "); chip("surface", SURFACE_WORD[sel.surface] || "the statistic itself", surfaceMenu); } }
  else if (sel.lens === "cruise") { chip("lens", "along a cruise track", () => lensMenu("along a cruise track")); w(": "); chip("cruise", cruiseLabel(c.cruiseItems), () => cruiseChip(c.cruiseItems, "ts-cruise")); stageMark(); }
  else if (sel.lens === "region") { chip("lens", "within regions", () => lensMenu("within regions")); w(": "); chip("layer", shownName(sel.layer), layerMenu); }
  else {
    // the section's y-axis is the realm: env cuts DEPTH on one cruise, bio has no depth (the tows are
    // depth-integrated) and cuts YEARS, so the sentence names the axis rather than saying "a section" twice over
    const sectionWord = sel.realm === "env" ? "as a depth section along line" : "as a station-by-year section along line";
    chip("lens", sectionWord, () => lensMenu(sectionWord)); w(" "); chip("line", String(sel.line), lineMenu);
    if (sel.realm === "env") { w(" on cruise "); chip("cruise", cruiseLabel(c.sectionCruiseItems), () => cruiseChip(c.sectionCruiseItems, "ts-section-cruise")); stageMark(); if (c.anomAvail ?? c.hasClim) { w(", "); chip("anom", anomWord, anomMenu); } }
    else w(" across all cruises");
  }
  // the map lenses that pool departures (Hexagons, Contours) say so, for an env variable with a baseline
  if ((sel.lens === "hex" || sel.lens === "contour") && sel.realm === "env" && c.anomAvail && (sel.anom || c.open)) { w(", "); chip("anom", anomWord, anomMenu); }
  w(", "); chip("years", yearsWord, yearsPop); w(" · "); chip("season", seasonWord, seasonPop);
  if (sel.cruises?.length) { const cw = sel.cruises.length <= 3 ? `cruise ${sel.cruises.join(", ")}` : `${sel.cruises.length} cruises`; w(" · "); chip("cruises", cw, () => <ChipMenu label={cw} title="the cruise filter — set in When" items={[{ label: "every cruise (clear)", selected: false, onSelect: () => setSel({ cruises: null }) }]} />); }
  if (c.hasDepthAxis) { w(" · "); chip("depth", depthWord, depthPop); }
  if (c.areaText) { w(" · "); chip("area", c.areaText, () => <ChipMenu label={c.areaText!} title="the Area filter — set in Refine" items={[{ label: "everywhere (clear the area)", selected: false, onSelect: () => setSel({ area: null }) }]} />, false, "only samples inside this area count — Refine › Area"); }
  if (nDs > 1 && c.open) { // "1 of 2 datasets" left the top card (Betty 2026-11-10): one dataset is always shown; the Source names it
    w(" · "); chip("datasets", dsLabel, datasetsPop); }
  w(".");

  // the legend reads the scale and the count; the STATUS is not here any more — it has its own toast over the map (App.tsx), where
  // a newcomer waiting on "engine warming…" will see it. The title stands above the legend, never beside it: a mouthful of a
  // sentence squeezed into a column beside an unwrapping legend was the 2026-09-07 bug.
  const foundKey = <span className="found-key"><span><i className="yes" />Found</span>{c.sel.zeros && <span><i />Not found</span>}</span>;
  // Range: one colour means one number in every view (Full, the default), or the colours fit the map on screen (Stretched)
  const colourCtl = !c.ready || !c.sel.data || !c.domain || c.foundKey ? null : c.canRescale
    ? <ChipMenu label={`Range: ${sel.rescale ? "Stretched" : "Full"}`} title="how the map's colours are spread over the numbers" className="range-menu" items={[
        { label: "Full", hint: "The same colours on every map, whatever years, seasons or areas you pick, so maps can be compared.", selected: !sel.rescale, onSelect: () => setSel({ rescale: false }) },
        { label: "Stretched", hint: "Fits the colours to the data in view, so small differences stand out. The same colour may mean a different number on another map.", selected: sel.rescale, onSelect: () => setSel({ rescale: true }) },
      ]} />
    : c.scaleNote ? <span className="hint"> · Range: {c.scaleNote}</span> : null;
  const legend = <span className="ts-legend" data-tour="legend">
    {!c.ready ? null : !c.sel.data ? <span className="hint">data off</span> : c.foundKey ? foundKey : c.domain ? <><span>{c.domain[0]}</span><span className="bar" style={{ background: c.bar }} /><span>{c.domain[1]} {c.unit}</span></> : <span className="hint">nothing drawn</span>}
    {c.sel.obs && <span className="hint" title="the Observations layer (Layers card): every site in the selection as a dot"> · <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, background: `#${c.sel.obs}`, boxShadow: "0 0 0 1px rgba(127,127,127,.6)", verticalAlign: "middle" }} /> every site sampled</span>}
    {colourCtl}
    <span className="hint">{c.sel.data && c.domain && !c.foundKey ? (c.canRescale || c.scaleNote ? "" : " · 5–95 %") : ""}{c.ready ? ` · ${c.countLabel ?? `${fmtN(c.count)} ${c.countWord ?? "observations"}`}` : ""}</span>
  </span>;
  return (
    <div className={`sentence${c.open ? " open" : ""}`} data-tour="sentence" style={c.band}>
      <div className={`ts${c.lean && !c.open ? " draggable" : ""}`} ref={card} role="group" aria-label="what the map shows" onPointerDown={grab}
        onDoubleClick={(e) => { if (c.lean && !(e.target as HTMLElement).closest("button, input, select, a, label")) { const z = { x: 0, y: 0 }; setOff(z); saveOff(z); } }}
        style={c.lean && !c.open && (off.x || off.y) ? { position: "relative", left: off.x, top: off.y } : undefined} title={c.lean && !c.open ? "Drag to move · double-click to re-centre" : undefined}>
        {c.busy && <span className="ts-load" aria-hidden="true"><i /></span>}
        {c.open ? <>
          <div className="ts-sent">{parts.map((p, i) => typeof p === "string" ? <span key={i} className="w">{p}</span> : <span key={p.key} className="ts-chip">{p.control ? p.control() : <span className="sc static">{p.text}</span>}</span>)}</div>
          <div className="ts-foot">{legend}<span className="sp" /><span className="hint">the same pickers as the Controls panel — change a part, the map follows</span><IconButton icon="ui-up" label="Done — back to the title" className="ts-toggle" onClick={c.onToggle} data-tour="sentence-toggle" /></div>
        </> : c.lean ? (() => {
          // head = the name and what is shown; filters = years · season · depth · area · datasets (the chips from "years" on)
          const iy = parts.findIndex((x) => typeof x !== "string" && x.key === "years");
          const head0 = parts.slice(0, Math.max(0, iy - 1)), filt0 = parts.slice(iy).filter((x, i, a) => !(i === a.length - 1 && x === "."));
          // the life stage is a filter, not part of the name: it moves off the title and leads the line below ("all life stages · all years · …")
          const is = head0.findIndex((x) => typeof x !== "string" && x.key === "stage");
          const head = is >= 0 ? head0.filter((_, i) => i !== is && i !== is - 1) : head0;
          const filt: Part[] = is >= 0 ? [head0[is], " · ", ...filt0] : filt0;
          const draw = (ps: Part[]) => ps.map((p, i) => typeof p === "string" ? (p === ", the " ? " · " : p) : p.bold ? <b key={p.key}>{p.text}</b> : <span key={p.key} className={p.key === "derived" ? "derived" : undefined} title={p.title}>{p.text}</span>);
          return <>
            <div className="ts-row lean-title">
              <span className="ts-text">{draw(head)}</span>
              <span className="ts-legend lt-scale" data-tour="legend">{!c.ready ? null : !c.sel.data ? <span className="hint">data off</span> : c.foundKey ? foundKey : c.domain ? <><span>{c.domain[0]}</span><span className="bar" style={{ background: c.bar }} /><span>{c.domain[1]} {c.unit}</span></> : <span className="hint">nothing drawn</span>}{colourCtl}</span>
              <button type="button" className="lt-details" onClick={c.onToggle} data-tour="sentence-toggle" title="change what the map shows">Details <Icon name="ui-down" size="0.9em" /></button>
            </div>
            <div className="lt-bottom">
              <div className="lt-filters">{draw(filt)}{c.ready ? <>{" · "}<span className={c.countNote ? "ct-note" : undefined} title={c.countNote ?? undefined}>{c.countLabel ?? `${fmtN(c.count)} ${c.countWord ?? "observations"}`}</span></> : ""}</div>
              {c.sources && c.sources.length > 0 && <div className="lt-source"><span>Source</span>
                {c.sources.map((x, i) => <span key={x.key}>{i > 0 && <span className="sep"> · </span>}<a href={x.url} target="_blank" rel="noopener" title={x.raw ? `${x.long ?? x.name} — the original source of the data` : `${x.long ?? x.name} — the dataset page, with its methods and citation`}>{x.name} <Icon name="ui-open" size="0.85em" /></a></span>)}
                {c.dsSwitch && c.dsSwitch.length > 1 && <ChipPop className="lt-switch" closeOnPick label={`${c.dsSwitch.length - 1} other${c.dsSwitch.length > 2 ? "s" : ""}`} title="show this from another dataset" width={300}>
                  {c.dsSwitch.map((d) => <button key={d.dk} type="button" className={`menu-item${d.go ? "" : " on"}`} disabled={!d.go} onClick={() => d.go?.()}>
                    <i className="dot" style={{ background: c.dsColor(d.dk) }} /><span>{d.nm}</span>{d.st && <span className="hint"> {d.st}</span>}</button>)}
                </ChipPop>}
                {c.onSources && <button type="button" className="lt-all" onClick={c.onSources} title="who collected the data, how to cite it, licences and contacts — for every dataset"><Icon name="ui-cite" size="0.95em" /> Attribution</button>}</div>}
            </div>
          </>; })() : <>
          <div className="ts-row">
            <span className="ts-text">{parts.map((p, i) => typeof p === "string" ? p : p.bold ? <b key={p.key}>{p.text}</b> : <span key={p.key} className={p.key === "derived" ? "derived" : undefined} title={p.title}>{p.text}</span>)}</span>
            <IconButton icon="ui-down" label="Change what the map shows" className="ts-toggle" onClick={c.onToggle} data-tour="sentence-toggle" />
          </div>
          <div className="ts-legend-row">{legend}</div>
        </>}
        {c.extra && <div className="ts-extra">{c.extra}</div>}
      </div>
    </div>);
}
