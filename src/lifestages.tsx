// the life stage boxes (src/stages.ts): every stage ticked to start, one link to clear or select them all
import type { ReactNode } from "react";
import { eggLarvaValue, stageMatches, stageValue, tickedStages } from "./stages";

export function LifeStageBoxes(p: { groups: string[]; counts: ReadonlyMap<string, number>; value: string | null; onChange: (v: string) => void; fmt: (n: number) => string }) {
  const on = tickedStages(p.value, p.groups), full = on.length === p.groups.length;
  const word = (g: string) => g[0].toUpperCase() + g.slice(1);
  const tip: Record<string, string> = { furcilia: "includes the numbered furcilia stages (F1, F2 …)", calyptopis: "includes the numbered calyptopis stages (C1, C2, C3)" };
  return <div className="what-stages multi" role="group" aria-label="life stage">
    <span className="wst-k">Life stage</span>
    {p.groups.map((g) => <label key={g} title={tip[g]}>
      <input type="checkbox" checked={on.includes(g)} onChange={(e) => p.onChange(stageValue(e.target.checked ? [...on, g] : on.filter((x) => x !== g), p.groups))} />
      <span>{word(g)}</span>{p.counts.has(g) && <span className="wst-n">{p.fmt(p.counts.get(g)!)}</span>}
    </label>)}
    <div className="wst-all"><button type="button" className="linkish" onClick={() => p.onChange(stageValue(full ? [] : p.groups, p.groups))}>{full ? "Clear all" : "Select all"}</button></div>
  </div>;
}

// fish eggs and larvae (src/stages.ts): tick one or both. A stage the dataset on the map lacks is greyed out
export function EggLarvaBoxes(p: { stages: readonly (readonly [string, number])[]; value: string | null; off: ReadonlySet<string>; offTitle: string; onChange: (v: string) => void; fmt: (n: number) => string; children?: ReactNode }) {
  const on = p.stages.map(([s]) => s).filter((s) => stageMatches(s, p.value));
  return <div className="what-stages" role="group" aria-label="life stage">
    <span className="wst-k">Life stage</span>
    {p.stages.map(([s, n]) => { const off = p.off.has(s); return <label key={s} className={off ? "off" : ""} title={off ? p.offTitle : undefined}>
      <input type="checkbox" disabled={off} checked={on.includes(s)} onChange={(e) => p.onChange(eggLarvaValue(e.target.checked ? [...on, s] : on.filter((x) => x !== s)))} />
      <span>{s[0].toUpperCase() + s.slice(1)}</span><span className="wst-n">{p.fmt(n)}</span>
    </label>; })}
    {on.length === 2 && <div className="wst-sw">Shows where either was found, not a combined count.</div>}
    {p.children}
  </div>;
}
