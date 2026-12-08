// the words for a sample with and without the species, by how its dataset looks for it: nets catch, the seabird and mammal
// survey has sightings, eDNA has a detection (Betty 2026-11-30), and each dataset names its own unit: a net is a tow, a seabird
// survey a transect, an eDNA filter a water sample (Betty 2026-12-01). Anything else, or a mix, reads as a catch / a sample.
export type SampleKind = "catch" | "sighting" | "presence";
const KIND: Record<string, SampleKind> = { "farallon_bird-mammal": "sighting", "calcofi_2022-edna": "presence" };
export function sampleKind(datasets: readonly string[]): SampleKind {
  const kinds = new Set(datasets.map((d) => KIND[d] ?? "catch"));
  return kinds.size === 1 ? [...kinds][0] : "catch";
}
// what one sample IS in each dataset; the plain word "sample" unless the dataset names its own unit (Betty 2026-12-06: a net tow
// was not right for every dataset). Datasets that disagree share "sample" too.
const NOUN: Record<string, string> = { "farallon_bird-mammal": "transect", "calcofi_2022-edna": "sample", "sio_mesopelagic-fish": "trawl", swfsc_cufes: "pump sample", "cce-lter_zoodb": "sample", "cce-lter_zooscan": "sample", "calcofi_phytoplankton": "water sample", "cce-lter_picoplankton-bacteria": "sample" };
export function sampleNoun(datasets: readonly string[]): string {
  const nouns = new Set(datasets.map((d) => NOUN[d] ?? "sample"));
  if (!datasets.length) return "sample";
  return nouns.size === 1 ? [...nouns][0] : "sample";
}

// what one sample is, for the (i) beside the count (Betty 2026-12-06: say "net" there, keep the count line plain)
const WHAT: Record<string, string> = {
  sample: "A sample is one collection at one place and time, for example one net haul.",
  tow: "A tow is one net haul.", trawl: "A trawl is one net haul.", transect: "A transect is one survey leg.", "water sample": "A water sample is one collection of water.",
};
// a dataset that can say it more exactly than its noun does
const WHAT_DS: Record<string, string> = {
  swfsc_ichthyo: "A sample is one net's catch of fish eggs and larvae. Several nets can be fished at the same place and time, so this counts nets, not locations.",
  "calcofi_2022-edna": "A sample is one filter of seawater (1 to 6 L from a Niskin bottle), tested for animal DNA.",
  "cce-lter_picoplankton-bacteria": "A sample is one bottle of seawater from one depth, counted by flow cytometry.",
};
const n = (v: number) => v.toLocaleString();
// found / none: how a sample that has the species and one that lacks it are described, by the kind of dataset
const PHRASE: Record<SampleKind, { found: string; none: string }> = {
  catch: { found: "caught it", none: "did not" },
  sighting: { found: "had sightings", none: "had none" },
  presence: { found: "had a detection", none: "had none" },
};
// the short form of "found" for the count line: "52,780 tows · 6,273 caught · 46,507 empty" (Betty 2026-12-05)
const SHORT: Record<SampleKind, string> = { catch: "caught", sighting: "sightings", presence: "detected" };
export interface SampleWords {
  found: string;                                       // "caught it", "had sightings", "had a detection"
  noun: string;                                        // "tow", "transect", "water sample"
  hover: string;                                       // what one sample is, shown by the (i) beside the count
  count: (k: number) => string;                        // "28 samples"
  split: (found: number, without: number) => string;   // zeros included: "24,030 caught it · 28,750 did not (counted as 0)"
  only: (without: number) => string;                   // zeros left out: "that caught it · 28,750 left out"
  statNote: string;                                    // under the "observations" statistic
  tip: string;                                         // the ⓘ beside "Include zeros"
  empty: (count: number) => string;                    // the empty map's line about samples taken
}
export function sampleWords(kind: SampleKind, noun: string, datasets: readonly string[] = []): SampleWords {
  const { found, none } = PHRASE[kind];
  const short = SHORT[kind];
  const pl = (k: number) => `${noun}${k === 1 ? "" : "s"}`;
  return {
    found, noun, hover: `${(datasets.length === 1 && WHAT_DS[datasets[0]]) || (WHAT[noun] ?? `A ${noun} is one sample taken.`)} ${short[0].toUpperCase()}${short.slice(1)}: ${noun}s with this species. Empty: ${noun}s without it.`,
    count: (k) => `${n(k)} ${pl(k)}`,
    split: (f, w) => `${n(f)} ${short} · ${n(w)} empty`,
    only: (w) => `that ${found} · ${n(w)} left out`,
    statNote: `Counts ${noun}s that ${found}; the ones that ${none} are not counted.`,
    tip: `On: every ${noun} taken counts, and one that ${none} is a 0 (in the download, a row with a value of 0).
Off: the map, the preview and the download keep only the ${noun}s that ${found}.`,
    empty: (c) => (kind === "catch" ? `${n(c)} ${pl(c)}, and every one came up empty for it.` : `${n(c)} ${pl(c)}, none that ${found}.`),
  };
}
