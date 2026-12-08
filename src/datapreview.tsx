// the Data preview tab in the bottom dock, beside Time (Betty 2026-11-28): how many rows the Download CSV will hold and
// its first few, from the same query as the file (bundle.ts observationsQuery), so the two cannot differ.
import { useEffect, useState } from "react";
import { describeCol, observationsQuery, previewObservations, CSV_MAX_ROWS, type CsvOpts, type CsvPreview } from "./bundle";
import type { ReproCtx } from "./reproduce";
import { allColumns, keptColumns, previewColumns, previewNote, PREVIEW_ROWS, type ColumnPick } from "./previewcols";

// "Show more" adds rows in steps, up to a table a browser draws quickly; the whole file is the download (Betty 2026-11-30)
const ROW_STEP = 25, ROWS_MAX = 200;
const isNum = (v: unknown) => v == null || /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(String(v));

export function DataPreview(p: { ctx: ReproCtx | null; opts: CsvOpts; sliceKey: string | null; unit: string; colPick: ColumnPick; onColPick: (c: ColumnPick) => void }) {
  // the file's SQL says everything the preview depends on; the slice key says which pick the table behind it holds
  const pickKey = p.ctx ? `${p.ctx.version}|${p.sliceKey}|${observationsQuery(p.ctx, p.opts).sql()}` : null;
  const [asked, setAsked] = useState<{ pick: string | null; rows: number }>({ pick: null, rows: PREVIEW_ROWS });
  const limit = asked.pick === pickKey ? asked.rows : PREVIEW_ROWS;   // a new pick starts short again
  const key = pickKey ? `${pickKey}|${limit}` : null;
  const [got, setGot] = useState<{ key: string; realm: "bio" | "env"; data?: CsvPreview; error?: string } | null>(null);
  useEffect(() => {
    const ctx = p.ctx;
    if (!key || !ctx) return;
    let live = true;
    const realm = ctx.sel.realm === "bio" ? "bio" as const : "env" as const;
    // a short wait, so a brush or a run of clicks asks once
    const t = setTimeout(() => {
      previewObservations(ctx, p.opts, limit)
        .then((data) => { if (live) setGot({ key, realm, data }); })
        .catch((e) => { console.error(e); if (live) setGot({ key, realm, error: String(e?.message ?? e) }); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const stale = !got || got.key !== key;
  if (got?.error && !stale) return <div className="dp"><div className="hint warn">The preview could not be read: {got.error}</div></div>;
  const d = got?.data;
  if (!d) return <div className="dp"><div className="hint" role="status">Reading the download…</div></div>;
  const pick = { realm: got!.realm, datasets: d.datasets, columns: d.columns, filled: new Set(d.filled) };
  const lead = previewColumns(pick);
  const all = allColumns(lead, d.columns, pick.filled);   // every column of the file: the ones that matter first, the rest a scroll away
  const kept = new Set(keptColumns(d.columns, pick.filled, p.colPick));
  const note = previewNote(pick, lead.filter((c) => kept.has(c)));
  // an unticked column stays in the table, greyed, so it can be ticked back (Betty 2026-11-30: the ticks sit by the names)
  const cls = (c: string) => [d.rows.every((r) => isNum(r[c])) ? "num" : "", kept.has(c) ? "" : "off"].filter(Boolean).join(" ");
  return (
    <div className={`dp${stale ? " stale" : ""}`} aria-busy={stale}>
      {d.rows.length > 0 && <div className="dp-scroll" tabIndex={0} role="region" aria-label="the first rows; scroll sideways for more columns">
        <table className="dp-table">
          <thead><tr>{all.map((c) => <th key={c} scope="col" className={cls(c)} title={describeCol(c, p.unit) || c}>
            <label><input type="checkbox" checked={kept.has(c)} disabled={kept.size === 1 && kept.has(c)} onChange={(e) => p.onColPick({ ...p.colPick, [c]: e.target.checked })} />{c}</label></th>)}</tr></thead>
          <tbody>{d.rows.map((r, i) => <tr key={i}>{all.map((c) => <td key={c} className={cls(c)}>{r[c] ?? ""}</td>)}</tr>)}</tbody>
        </table>
      </div>}
      <div className="dp-bar">
        <b>{d.rows.length < d.n ? `Preview first ${d.rows.length} of ${d.n.toLocaleString()} rows` : `Preview all ${d.n.toLocaleString()} ${d.n === 1 ? "row" : "rows"}`}</b>
        <span className="hint">{stale ? "updating…" : d.n ? `${kept.size} of ${d.columns.length} columns ticked for download` : "nothing under these filters"}</span>
        {Object.keys(p.colPick).length > 0 && <button type="button" className="linkish" onClick={() => p.onColPick({})}>Reset columns</button>}
        {d.n > CSV_MAX_ROWS && <span className="hint warn">Too many rows for one CSV: narrow the years or the area, or use Zip.</span>}
        {note && d.rows.length > 0 && <span className="hint dp-note">{note}</span>}
        <span className="dp-rows">
          {d.rows.length < d.n && limit >= ROWS_MAX && <span className="hint">Download the CSV for the rest.</span>}
          {limit > PREVIEW_ROWS && <button type="button" className="linkish" onClick={() => setAsked({ pick: pickKey, rows: PREVIEW_ROWS })}>Show less</button>}
          {d.rows.length < d.n && limit < ROWS_MAX && <button type="button" className="dp-more" disabled={stale} onClick={() => setAsked({ pick: pickKey, rows: Math.min(ROWS_MAX, limit < ROW_STEP ? ROW_STEP : limit + ROW_STEP) })}>Show more</button>}
        </span>
      </div>
    </div>);
}
