// reads the tables behind the pooled-region phytoplankton view (phyto.ts): the release's own, or, before the release
// has them, the local test files in dev-data/phyto/ (`?phytodev=1`, dev server only; never built or committed)
import { engine } from "./engine";
import { matchIds, parseCsv, PHYTO_DK, shapeData, type PhytoData, type PhytoSource } from "./phyto";

/** asked for once with `?phytodev=1` and remembered for this browser tab (the app rewrites the link as you click);
 *  `?phytodev=0` forgets it */
export const PHYTO_TEST_ASKED: boolean = (() => {
  if (!import.meta.env.DEV) return false;
  const v = new URLSearchParams(location.search).get("phytodev");
  try {
    if (v === "1") sessionStorage.setItem("phytodev", "1");
    if (v === "0") sessionStorage.removeItem("phytodev");
    return sessionStorage.getItem("phytodev") !== "0";
  } catch { return v !== "0"; }
})();

async function testFile(name: string) {
  const url = `${import.meta.env.BASE_URL}dev-data/phyto/${name}.csv`;
  const res = await fetch(url);
  const text = res.ok ? await res.text() : "";
  // a dev server answers a missing file with the app's own page
  if (!text || text.trimStart().startsWith("<")) throw new Error(`the test file dev-data/phyto/${name}.csv is not there: unzip phyto-test-data.zip into the explore folder`);
  return parseCsv(text);
}

/** the group name of every sum row: all the picker needs to count the totals, from the one small table */
export async function loadSumGroups(source: PhytoSource, ensure: (name: string) => Promise<unknown>): Promise<string[]> {
  if (source === "release") await ensure("phyto_group_sum.parquet");
  const rows: Record<string, unknown>[] = source === "test" ? await testFile("sums") : await engine.exec("SELECT taxon_group FROM 'phyto_group_sum.parquet'", "phyto_sum_groups");
  return rows.map((r) => String(r.taxon_group ?? ""));
}

export async function loadPhyto(source: PhytoSource, ensure: (name: string) => Promise<unknown>): Promise<PhytoData> {
  if (source === "test") {
    const [counts, sums, species, refs, regions] = await Promise.all(["counts", "sums", "species", "references", "regions"].map(testFile));
    return shapeData("release", { counts, sums, species, refs, regions });
  }
  const all = async (t: string, cols = "*") => { await ensure(`${t}.parquet`); return engine.exec(`SELECT ${cols} FROM '${t}.parquet'`, t); };
  const [counts, sums, species, refs, regions] = await Promise.all([
    all("phyto_count"), all("phyto_group_sum"), all("phyto_species"), all("phyto_reference"),
    all("region", "region_key, description, station_codes"),   // not the geometry: the outlines are phytoregions.ts
  ]);
  const data = shapeData(source, { counts, sums, species, refs, regions });
  // obs_id and the other columns the release assigns. The file is whole without them, so a failure only leaves them blank
  try {
    await ensure("obs_bio.parquet");
    const obs = await engine.exec(`SELECT * FROM 'obs_bio.parquet' WHERE dataset_key = '${PHYTO_DK}'`, "phyto_obs");
    data.ids = matchIds(data.counts, obs);
  } catch (e) { console.warn("phytoplankton: obs_bio ids not read", e); }
  return data;
}
