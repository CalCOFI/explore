// the pooled-region phytoplankton dataset inside the app (phyto.ts has the rules): what its pick changes in the Find data
// panel, the title card, the Time card and the Data preview. The pieces are the app's own — the step groups, the year
// slider, the season row, the cruise picker, the Where list, View as, the download card, the dock and the dialog — with
// the choices this dataset does not have left out: its samples are pooled by region, so there is no station, depth,
// statistic or other view.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import JSZip from "jszip";
import {
  bundleFiles, CITE_FALLBACK, CODE_COLS, codeRows, csvParts, cruiseChoices, cruiseName, cruiseYear, DICT, fileStem, filterOf, groupsIn, OBS_COLS, obsRow, obsRows,
  PARAMS, PHYTO_DK, PHYTO_NOTE, pickedIndexes, PREVIEW_ROWS, previewOrder, REF_COLS, refRows, REG_COLS, REGIONS, regRows, regionsLabel, seasonsLabel, stationWords, sumCounts,
  SUM_COLS, sumRows, timeRows, toggleGroup, toggleRegion, toggleSeason, UNITS, YEAR_GROUPS, yearsLabel, yearsOf,
  type Filter, type OutRow, type Param, type PhytoData, type PhytoSource,
} from "./phyto";
import { loadPhyto, loadSumGroups } from "./phytodata";
import { citationMd, citationOf, releaseCitation, datasetPageUrl, doiUrl, dsName } from "./cite";
import { csv, saveBlob } from "./export";
import { DownloadBar, ViewAs } from "./leanpanel";
import { Picker, type PickerItem } from "./picker";
import { Group, NumInput, YearSlider } from "./ui";
import { Modal } from "./help";
import { Icon } from "./icons";
import { YearStrip } from "./charts";
import { ordered, yearComplete } from "./ranges";
import { YEAR_OPEN, type Sel } from "./state";
import type { Row } from "./engine";
import type { Catalog } from "./release";

const SEASON_NAMES = ["Winter", "Spring", "Summer", "Fall"], SEASON_MONTHS = ["Dec–Feb", "Mar–May", "Jun–Aug", "Sep–Nov"];
const fmt = (n: number) => n.toLocaleString("en-US");

const cache = new Map<string, Promise<PhytoData>>();

/** how many sums each total has, for the picker; null until read, and the totals then show no count */
export function useSumCounts(source: PhytoSource | null, version: string | null, ensure: (name: string) => Promise<unknown>): number[] | null {
  const [counts, setCounts] = useState<number[] | null>(null);
  useEffect(() => {
    if (!source || !version) return;
    let live = true;
    loadSumGroups(source, ensure).then((g) => { if (live) setCounts(sumCounts(g)); }).catch((e) => console.warn("phytoplankton: sums not counted", e));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, version]);
  return counts;
}

/** the dataset's tables, read the first time it is picked, and what the panel's choices leave of them */
export function usePhyto(on: boolean, source: PhytoSource | null, version: string | null, ensure: (name: string) => Promise<unknown>, sel: Sel) {
  const key = on && source && version ? `${source}|${version}` : null;
  const [got, setGot] = useState<{ key: string; data?: PhytoData; error?: string } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    if (!cache.has(key)) cache.set(key, loadPhyto(source!, ensure));
    cache.get(key)!.then((data) => { if (live) setGot({ key, data }); })
      .catch((e) => { cache.delete(key); console.error(e); if (live) setGot({ key, error: String(e?.message ?? e) }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const data = key && got?.key === key ? got.data ?? null : null, error = key && got?.key === key ? got.error ?? null : null;
  const param = PARAMS[sel.phyto ?? 0] ?? PARAMS[0];
  return useMemo(() => {
    const years = data ? yearsOf(data) : [];
    const f = filterOf({ years: sel.years, months: sel.months, q: sel.q, regions: sel.phytoRegions, cruises: sel.phytoCr, groups: sel.phytoGroups }, years);
    const totals = !!param.groups;
    const idx = data && !totals ? pickedIndexes(data, f) : [], sums = data ? sumRows(data, f, param) : [];
    return { data, error, param, years, f, totals, idx, sums, n: totals ? sums.length : idx.length };
  }, [data, error, param, sel.years, sel.months, sel.q, sel.phytoRegions, sel.phytoCr, sel.phytoGroups]);
}
export type PhytoShown = ReturnType<typeof usePhyto>;

/** the choices in force, in words (the title card, the phone sheet's summary, the folded panel's pill) */
export function phytoWords(v: PhytoShown): string[] {
  if (!v.data) return [];
  return [yearsLabel(v.f, v.years) || "no years", seasonsLabel(v.f) || "all seasons", regionsLabel(v.f),
    v.f.cruises.length ? (v.f.cruises.length === 1 ? cruiseName(v.f.cruises[0]) : `${v.f.cruises.length} cruises`) : ""].filter(Boolean);
}
const countText = (v: PhytoShown) => `${fmt(v.n)} ${v.totals ? (v.n === 1 ? "group sum" : "group sums") : v.n === 1 ? "observation" : "observations"}`;

/** the title card over the map, in the shape of the app's own */
export function PhytoTitle(p: { v: PhytoShown; dataset: Row | undefined; style: React.CSSProperties; onSources: () => void }) {
  const d = p.dataset as any, url = (d?.link_data_source as string) || (d ? doiUrl(d) : "") || datasetPageUrl(PHYTO_DK);
  const [open, setOpen] = useState(false);
  return <div className="sentence" data-tour="sentence" style={p.style}>
    <div className="ts" role="group" aria-label="what the map shows">
      <div className="ts-row lean-title"><span className="ts-text"><b>{p.v.param.name}</b> · pooled regions</span>
        <button type="button" className="lt-details" aria-expanded={open} onClick={() => setOpen(!open)} data-tour="sentence-toggle" title="which stations are pooled into each region">Details <Icon name={open ? "ui-up" : "ui-down"} size="0.9em" /></button>
      </div>
      <div className="lt-bottom">
        <div className="lt-filters">{p.v.data ? [...phytoWords(p.v), countText(p.v)].join(" · ") : p.v.error ? "not read" : "reading…"}</div>
        <div className="lt-source"><span>Source</span><a href={url} target="_blank" rel="noopener" title="the original source of the data">{d ? dsName(d) : "Venrick phytoplankton"} <Icon name="ui-open" size="0.85em" /></a>
          <button type="button" className="lt-all" onClick={p.onSources} title="who collected the data, how to cite it, licences and contacts"><Icon name="ui-cite" size="0.95em" /> Attribution</button></div>
      </div>
      {open && p.v.data && <div className="phyto-details">
        <dl>{p.v.data.regions.map((r) => <div key={r.key} className={p.v.f.regions.includes(r.key) ? "" : "off"}><dt>{r.key}</dt><dd>{stationWords(r.stations).map((w) => <span key={w}>{w}</span>)}</dd></div>)}</dl>
        <div>Line then station</div>
      </div>}
    </div>
  </div>;
}

function Table(p: { cols: string[]; rows: OutRow[] }) {
  const isNum = (c: string) => p.rows.some((r) => r[c] != null && r[c] !== "") && p.rows.every((r) => r[c] == null || r[c] === "" || /^-?\d+(\.\d+)?$/.test(String(r[c])));
  const right = new Set(p.cols.filter(isNum));
  return <table className="dp-table">
    <thead><tr>{p.cols.map((c) => <th key={c} scope="col" className={right.has(c) ? "num" : ""} title={DICT[c] ?? c}>{c}</th>)}</tr></thead>
    <tbody>{p.rows.map((r, i) => <tr key={i}>{p.cols.map((c) => <td key={c} className={right.has(c) ? "num" : ""}>{r[c] ?? ""}</td>)}</tr>)}</tbody>
  </table>;
}

/** the provider's three tables: Regions, Species Codes, Species Code References */
function Metadata(p: { data: PhytoData; onClose: () => void }) {
  const tabs = [
    { name: "Regions", cols: REG_COLS, rows: regRows(p.data) }, { name: "Species Codes", cols: CODE_COLS, rows: codeRows(p.data) },
    { name: "Species Code References", cols: REF_COLS, rows: refRows(p.data) },
  ];
  const [tab, setTab] = useState(0);
  return createPortal(<Modal id="phyto-meta" wide icon="ui-data" title="Phytoplankton metadata" onClose={p.onClose}>
    <span className="seg" role="group" aria-label="table">{tabs.map((t, i) => <button key={t.name} type="button" className={i === tab ? "on" : ""} aria-pressed={i === tab} onClick={() => setTab(i)}>{t.name}</button>)}</span>
    <div className="phyto-meta-table"><Table cols={tabs[tab].cols} rows={tabs[tab].rows} /></div>
  </Modal>, document.body);
}

export interface PhytoPanelProps {
  v: PhytoShown; sel: Sel; setSel: (p: Partial<Sel>) => void; version: string; catalog: Catalog | null;
  dataset: Row | undefined; measurement: Row | undefined; dot: string; native: boolean; phone: boolean;
  onPick: () => void; onCite: () => void; onLink: () => void; onPreview?: () => void; previewOn?: boolean;
}

/** the Find data panel's steps while this dataset is the pick */
export function PhytoPanel(p: PhytoPanelProps) {
  const { v, sel, setSel } = p, { data, f, years, param } = v;
  const [meta, setMeta] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const first = years[0] ?? 1996, last = years[years.length - 1] ?? 2022;
  const clamp = (y: number) => Math.min(last, Math.max(first, y));
  const shown: [number, number] = [clamp(sel.years[0]), clamp(sel.years[1])];
  const narrowed = !!sel.months || sel.years[0] > first || sel.years[1] < last || !!sel.phytoGroups;
  const setYears = (a: number, b: number) => setSel({ years: a <= first && b >= last ? [1949, YEAR_OPEN] : [a, b], months: null, phytoGroups: null });
  const lit = sel.phytoGroups ?? groupsIn(f.from, f.to);
  const group = (i: number) => {
    const t = toggleGroup({ ...f, groups: lit.length ? lit : [i] }, i, years);
    setSel({ years: t.from <= first && t.to >= last ? [1949, YEAR_OPEN] : [t.from, t.to], months: null, phytoGroups: t.groups.length === YEAR_GROUPS.length ? null : t.groups });
  };
  const season = (q: number) => { const s = toggleSeason(f, q).seasons; setSel({ q: s.length === 4 ? null : s }); };
  const region = (r: string) => { const s = toggleRegion(f, r).regions; setSel({ phytoRegions: s.length === REGIONS.length ? null : s }); };
  const cruises = useMemo<PickerItem[]>(() => (data ? cruiseChoices(data, f, "") : []).map((c) => ({
    key: c.cruise, label: cruiseName(c.cruise), sub: c.regions.length === REGIONS.length ? "4 regions" : c.regions.join(", "), n: 0, year: cruiseYear(c.cruise),
    search: `${cruiseYear(c.cruise)}-${c.cruise.slice(2)} ${cruiseYear(c.cruise)}${c.cruise.slice(2)} ${c.cruise}`,
  })), [data, f]);

  const download = async (what: "csv" | "zip") => {
    if (!data) return;
    setBusy(what === "csv" ? "Writing the CSV…" : "Building the zip…"); setFailed(null);
    try {
      await new Promise((r) => setTimeout(r, 30)); // let the button say so before the work starts
      const stem = fileStem(data, f, p.version);
      if (what === "csv") {
        const parts = v.totals ? csvParts(SUM_COLS, v.sums) : csvParts(OBS_COLS, obsRows(data, v.idx));
        saveBlob(new Blob(parts, { type: "text/csv" }), `${stem}${v.totals ? "_group_sums" : ""}.csv`);
        return;
      }
      const cite = (p.dataset && citationOf(p.dataset)) || CITE_FALLBACK;
      const ds = p.dataset ?? { dataset_key: PHYTO_DK, citation_main: CITE_FALLBACK, license: "CC0-1.0" };
      const mt = data.source === "release" && p.measurement ? p.measurement
        : { measurement_type: "phytoplankton_abundance", units: UNITS, description: "Abundance in water pooled by region from about 5-15 m" };
      const head = data.source === "release" ? `Cite this dataset and the CalCOFI integrated database release **${p.version}**:\n\n${releaseCitation(p.catalog, p.version)}\n\n` : "";
      const zip = new JSZip();
      const all = bundleFiles(data, param, f, { release: p.version, url: location.href, citationMd: `# Citations\n\n${head}${citationMd({ ...ds, citation_main: cite })}`, datasetCsv: csv([ds]), measurementCsv: csv([mt]) });
      for (const [path, parts] of Object.entries(all)) zip.file(path, new Blob(parts));
      saveBlob(await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } }), `${stem}.zip`);
    } catch (e: any) { console.error(e); setFailed(`The download did not work: ${e?.message ?? e}`); }
    finally { setBusy(null); }
  };

  return <div className="lean-steps">
    <div className="lean-what">
      <Group title="What" icon="ui-data" data-tour="data" className="step">
        <div className="what-box">
          <button type="button" className="picker-btn what-card" data-tour="picker" onClick={p.onPick} title="choose a different species or measurement">
            <span className="dots"><i className="dot" style={{ background: p.dot }} /></span>
            <span className="picker-val">{param.name}<small>{param.sub}</small></span>
          </button>
        </div>
        <div className="hint">{PHYTO_NOTE}{data && <> <button type="button" className="linkish" onClick={() => setMeta(true)}>Metadata</button></>}</div>
        {v.error && <div className="hint warn" role="alert">The phytoplankton data could not be read: {v.error}</div>}
        {!data && !v.error && <div className="hint" role="status">Reading the phytoplankton data…</div>}
      </Group>
    </div>
    {data && <>
      <Group title="When" icon="ui-years" className="step opt when-group">
        {narrowed && <button type="button" className="linkish ys-reset" onClick={() => setYears(first, last)}>Show all years</button>}
        <YearSlider min={first} max={last} value={shown} onCommit={(y) => setYears(y[0], y[1])}
          left={<NumInput value={shown[0]} min={first} max={last} width={58} label="first year" live={(t) => yearComplete(t, first, last)} onCommit={(y) => setYears(...ordered(y, shown[1]))} />}
          right={<NumInput value={shown[1]} min={first} max={last} width={58} label="last year" live={(t) => yearComplete(t, first, last)} onCommit={(y) => setYears(...ordered(shown[0], y))} />} />
        <div className="phyto-groups" role="group" aria-label="year groups">{YEAR_GROUPS.map(([a, b], i) => <button key={a} type="button" className={lit.includes(i) ? "on" : ""} aria-pressed={lit.includes(i)} onClick={() => group(i)}>{a}–{b}</button>)}</div>
        <div className="season-row sr-d"><span className="seg">{[1, 2, 3, 4].map((q) => { const on = f.seasons.includes(q); return <button key={q} type="button" className={`sr-${["w", "s", "u", "f"][q - 1]}${on ? " on" : ""}`} aria-pressed={on} onClick={() => season(q)} title={`${on ? "Click to leave out" : "Click to include"} ${SEASON_NAMES[q - 1]}`}><span className="sr-bar" /><span className="sr-n">{SEASON_NAMES[q - 1]}</span><span className="sr-m">{SEASON_MONTHS[q - 1]}</span></button>; })}</span></div>
        <div className="cruise-pick">
          <Picker id="phyto-cruise" label="Cruise" value={f.cruises.length ? "Add another cruise…" : "Any cruise"} items={cruises}
            onChange={(k) => setSel({ phytoCr: [...f.cruises, k] })} sorts={["recent", "old"]} plain="cruises" placeholder="Search year or month" native={p.native} sheet={p.phone} />
          {!!f.cruises.length && <div className="ls-chips">
            {f.cruises.map((c) => <span key={c} className="ls-chip">{cruiseName(c)}<button type="button" aria-label={`remove cruise ${cruiseName(c)}`} onClick={() => { const n = f.cruises.filter((x) => x !== c); setSel({ phytoCr: n.length ? n : null }); }}>×</button></span>)}
            {f.cruises.length > 1 && <button type="button" className="linkish" onClick={() => setSel({ phytoCr: null })}>Clear</button>}
          </div>}
        </div>
      </Group>
      <Group title="Where" icon="ui-filter" data-tour="area" className="step opt">
        <div className="where-stn">
          <div className="ws-lab" style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>Pooled regions
            <button type="button" className="linkish" style={{ fontSize: "0.8em" }} title="what each region code means: opens the Regions table in the Data preview" onClick={() => showRegionsTable(p.previewOn ? undefined : p.onPreview)}>Region codes</button></div>
          {data.regions.map((r) => <label key={r.key} className="ws-opt">
            <input type="checkbox" checked={f.regions.includes(r.key)} onChange={() => region(r.key)} />
            <span className="ws-name">{r.key}{r.description && r.description !== r.key && <> <span className="ws-lines">{r.description}</span></>}</span>
          </label>)}
        </div>
      </Group>
      <ViewAs bio lens="region" only={["region"]} onLens={() => {}} note="Samples are pooled by region, so this is the only view." />
      {failed && <div className="hint warn" role="alert">{failed}</div>}
      <DownloadBar count={v.n ? <>{fmt(v.n)} {v.n === 1 ? "row" : "rows"}<span style={{ fontWeight: 400 }}>{v.totals ? " · the provider's group sums" : " · by species code, cruise and region"}</span></> : "No rows under these choices"}
        busy={busy} disabled={!v.n} onCsv={() => download("csv")} onZip={() => download("zip")} onCopy={() => {}} code={false} onCite={p.onCite} onLink={p.onLink} onPreview={p.onPreview} previewOn={p.previewOn}
        tips={{ csv: "the rows behind these choices, as one CSV", zip: "the rows, the provider's group sums, the three metadata tables and the citation" }} />
    </>}
    {meta && data && <Metadata data={data} onClose={() => setMeta(false)} />}
  </div>;
}

/** the Time card: how many rows each year holds under the other choices; a brush sets the years */
export function PhytoYears(p: { v: PhytoShown; sel: Sel; setSel: (p: Partial<Sel>) => void; years: [number, number]; yearMax: number; theme: string }) {
  const rows = useMemo(() => (p.v.data ? timeRows(p.v.data, p.v.f, p.v.param) : []), [p.v]);
  return <YearStrip rows={rows} monthRows={null} years={p.years} months={null} yearMax={p.yearMax} theme={p.theme} mode="n" unit={UNITS} stat="n" ramp={null} countWord={p.v.totals ? "group sums" : "observations"}
    view={p.sel.yview} onView={(view) => p.setSel({ yview: view })} onYears={(y) => p.setSel({ years: y ?? [1949, YEAR_OPEN], months: null, phytoGroups: null })} />;
}

/** a region code in the Where list opens the Data preview on the Regions table (the file a code is explained in) */
let wantFile: string | null = null;
const REGIONS_FILE = "venrick_regions.csv";
export const showRegionsTable = (open?: () => void) => { wantFile = REGIONS_FILE; window.dispatchEvent(new Event("phyto-file")); open?.(); };

/** the Data preview tab: each file of the download, its first rows and how many it holds */
export function PhytoPreview(p: { v: PhytoShown }) {
  const { data, f, totals, idx, sums } = p.v;
  const [file, setFile] = useState(() => { const w = wantFile; wantFile = null; return w ?? "observations.csv"; });
  useEffect(() => { const go = () => { if (wantFile) { setFile(wantFile); wantFile = null; } }; window.addEventListener("phyto-file", go); return () => window.removeEventListener("phyto-file", go); }, []);
  const files = [...(totals ? [] : ["observations.csv"]), "group_sums.csv", "venrick_regions.csv", "venrick_species_codes.csv", "venrick_species_references.csv"];
  const shown = files.includes(file) ? file : files[0];
  const columns = useMemo(() => (data && idx.length ? previewOrder(data, idx) : OBS_COLS), [data, idx]);
  if (!data) return <div className="dp"><div className={`hint${p.v.error ? " warn" : ""}`} role="status">{p.v.error ? `The preview could not be read: ${p.v.error}` : "Reading the download…"}</div></div>;
  const t: { cols: string[]; rows: OutRow[]; n: number } = shown === "observations.csv" ? { cols: columns, rows: idx.slice(0, PREVIEW_ROWS).map((i) => obsRow(data, i)), n: idx.length }
    : (([cols, rows]: [string[], OutRow[]]) => ({ cols, rows: shown === "venrick_species_codes.csv" || shown === "venrick_species_references.csv" ? rows : rows.slice(0, PREVIEW_ROWS), n: rows.length }))(
      shown === "group_sums.csv" ? [SUM_COLS, sums] : shown === "venrick_regions.csv" ? [REG_COLS, regRows(data)] : shown === "venrick_species_codes.csv" ? [CODE_COLS, codeRows(data)] : [REF_COLS, refRows(data)]);
  const note = shown === "observations.csv" ? "A value is blank, with measurement_qual −1, where a species was seen but not counted."
    : shown === "group_sums.csv" ? "The provider's own sums, kept apart so they are not counted twice." : "";
  return <div className="dp">
    <div className="phyto-files"><span className="seg" role="group" aria-label="file in the download">{files.map((x) => <button key={x} type="button" className={shown === x ? "on" : ""} aria-pressed={shown === x} onClick={() => setFile(x)}>{x}</button>)}</span></div>
    {t.rows.length > 0 && <div className="dp-scroll" tabIndex={0} role="region" aria-label="the first rows; scroll sideways for more columns"><Table cols={t.cols} rows={t.rows} /></div>}
    <div className="dp-bar">
      <b>{fmt(t.n)} {t.n === 1 ? "row" : "rows"}</b>
      <span className="hint">{t.n ? `${t.cols.length} columns` : "nothing under these choices"}</span>
      {note && t.rows.length > 0 && <span className="hint dp-note">{note}</span>}
    </div>
  </div>;
}
