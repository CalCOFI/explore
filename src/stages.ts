// several life stages at once (Betty 2026-11-29, the krill dataset): the stages are ticked, all of them by default, and
// added together tow by tow (sql/stage_combine.sql). The numbered stages (furcilia F1–F7, calyptopis C1–C3) fold into
// their stage: in the release v2026.11.26 obs table a tow records a species under one or the other (of 45,465 tow ×
// species pairs, one holds both "furcilia" and numbered furcilia, and there the first is smaller than the numbered ones),
// so adding them counts nothing twice. Downloads keep the original stage names.
// `sel.stage` (the URL's stage=) then reads: "all", "none", or the ticked stages joined by commas.

/** datasets whose stages are ticked and added; every other dataset shows one stage at a time */
export const MULTI_STAGE_DATASETS = new Set<string>(["cce-lter_euphausiids"]);
export const ALL_STAGES = "all", NO_STAGE = "none";
const ORDER = ["juvenile", "adult", "furcilia", "calyptopis", "metanauplius", "damaged", "larvae"];

/** "furcilia F3" -> "furcilia" */
export const stageGroup = (s: string) => s.replace(/ [CF][0-9]+$/, "");

export const isMultiStage = (rows: readonly { dataset_key: string }[]) => rows.length > 0 && rows.every((r) => MULTI_STAGE_DATASETS.has(r.dataset_key));

/** the groups a species has, in the card's order */
export function stageGroups(stages: readonly (string | null)[]): string[] {
  const have = [...new Set(stages.filter((s): s is string => s != null).map(stageGroup))];
  const rank = (g: string) => { const i = ORDER.indexOf(g); return i < 0 ? ORDER.length : i; };
  return have.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** is a row of this stage part of the selection? Also the one-stage case: `selected` is then that stage's name */
export function stageMatches(row: string | null, selected: string | null): boolean {
  if (selected == null) return row == null;
  if (selected === ALL_STAGES) return true;
  if (row == null || selected === NO_STAGE) return false;
  const on = selected.split(",");
  return on.includes(row) || on.includes(stageGroup(row));
}

/** the ticked groups */
export const tickedStages = (selected: string | null, groups: readonly string[]) => groups.filter((g) => stageMatches(g, selected));

/** the selection's `stage` value for a set of ticked groups */
export function stageValue(on: readonly string[], groups: readonly string[]): string {
  const kept = groups.filter((g) => on.includes(g));
  return kept.length === groups.length ? ALL_STAGES : kept.length ? kept.join(",") : NO_STAGE;
}

/** a link's stage= made to fit the species: numbered stages read as their group, unknown names drop out, nothing = all */
export function normalizeStage(selected: string | null, groups: readonly string[]): string {
  if (selected == null || selected === ALL_STAGES) return ALL_STAGES;
  if (selected === NO_STAGE) return NO_STAGE;
  const on = selected.split(",").map(stageGroup).filter((g) => groups.includes(g));
  return on.length ? stageValue(on, groups) : ALL_STAGES;
}

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
/** the SQL predicate on a slice row's life_stage */
export function stageSql(selected: string | null): string {
  if (selected == null || selected === ALL_STAGES) return "TRUE";
  if (selected === NO_STAGE) return "FALSE";
  return `regexp_replace(life_stage, ' [CF][0-9]+$', '') IN (${selected.split(",").map(lit).join(", ")})`;
}

/** the selection in words, for the title line, file notes and messages */
export function stageWords(selected: string | null): string {
  if (selected == null || selected === ALL_STAGES) return "all life stages";
  if (selected === NO_STAGE) return "no life stage";
  if (selected === BOTH_STAGES) return "egg or larva";
  return selected.split(",").join(", ");
}

// fish eggs and larvae (Betty 2026-11-30): boxes too, but never added together. One ticked reads as that stage always
// has (`stage=egg`); both (`stage=egg,larva`) mark each sample where either was found (sql/stage_presence.sql)
export const EGG_LARVA = ["egg", "larva"];
export const BOTH_STAGES = "egg,larva";

/** a pick whose recorded stages are egg and larva only (a row with no stage, eDNA's, does not count against it) */
export function isEggLarva(rows: readonly { dataset_key: string; life_stage: string | null }[]): boolean {
  const staged = rows.filter((r) => r.life_stage != null);
  return !isMultiStage(rows) && staged.length > 0 && staged.every((r) => EGG_LARVA.includes(r.life_stage!));
}

/** the `stage` value for a set of ticked egg / larva boxes */
export function eggLarvaValue(on: readonly string[]): string {
  const kept = EGG_LARVA.filter((s) => on.includes(s));
  return kept.length === 2 ? BOTH_STAGES : kept[0] ?? NO_STAGE;
}

/** a link's stage= made to fit the stages in view; null = none of what it names is there, so the app picks one */
export function fitEggLarva(selected: string | null, have: ReadonlySet<string | null>): string | null {
  if (selected === NO_STAGE) return NO_STAGE;
  const asked = selected === ALL_STAGES ? EGG_LARVA : selected?.split(",") ?? [];
  const on = EGG_LARVA.filter((s) => asked.includes(s) && have.has(s));
  return on.length ? eggLarvaValue(on) : null;
}

/** both ticked: a place on the map reads found (1) or not found (0), never a number */
export function foundRow<T extends Record<string, any>>(r: T): T {
  const f = Number(r.n_found ?? r.mean ?? 0) > 0 ? 1 : 0;
  return { ...r, mean: f, med: f, ...("lo" in r ? { lo: f, hi: f } : {}) };
}
