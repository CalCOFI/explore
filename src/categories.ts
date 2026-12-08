// the category vocabulary (plan D14, Appendix A) — the registry the release will carry as
// metadata/category.csv (+ measurement_type.category, coverage.json variables[].category). Until a
// release ships those columns, env variables are classified by the keyword rule ported VERBATIM from
// db-viz-station's contentKeywordGroup() (public/app.js), which has already paid for its false
// positives ("dic" in Dictyochophyceae, "par" in Bonaparte's Gull). Bio taxa take their dataset's
// `category` from the release's dataset table (every ingest declares one), with the station app's
// map as the pre-engine fallback. DELETE the keyword rule when coverage.json carries `category`.
import type { IconName } from "./icons";

export const CATEGORY_ORDER = [
  "Physical Oceanography", "Nutrients & Chemistry", "Carbonate System", "Productivity & Pigments", "Meteorology & Sea State",
  "Fish Eggs & Larvae", "Zooplankton", "Seabirds & Marine Mammals", "Euphausiids (Krill)", "Mesopelagic Fish", "Phytoplankton", "Picoplankton & Bacteria",
] as const;
export type Category = (typeof CATEGORY_ORDER)[number] | "Other";
export const CATEGORY_ICON: Record<string, IconName> = {
  "Physical Oceanography": "cat-physical", "Nutrients & Chemistry": "cat-nutrients", "Carbonate System": "cat-carbonate",
  "Productivity & Pigments": "cat-productivity", "Meteorology & Sea State": "cat-meteorology", "Phytoplankton": "cat-phytoplankton",
  "Picoplankton & Bacteria": "cat-picoplankton", "Zooplankton": "cat-zooplankton", "Euphausiids (Krill)": "cat-krill",
  "Fish Eggs & Larvae": "cat-ichthyo", "Mesopelagic Fish": "cat-fish", "Seabirds & Marine Mammals": "cat-birds-mammals", Other: "cat-other",
};
export const categoryRank = (c: string) => { const i = (CATEGORY_ORDER as readonly string[]).indexOf(c); return i === -1 ? 99 : i; };
export const categoryIcon = (c: string | null | undefined): IconName => CATEGORY_ICON[c ?? ""] ?? "cat-other";

// the pre-engine fallback for a dataset's category (the release's dataset.category wins once loaded)
export const DATASET_CATEGORY_FALLBACK: Record<string, string> = {
  swfsc_ichthyo: "Fish Eggs & Larvae", swfsc_cufes: "Fish Eggs & Larvae",
  "cce-lter_zoodb": "Zooplankton", "cce-lter_zooscan": "Zooplankton", "sio_pic-zooplankton": "Zooplankton", calcofi_phyllosoma: "Zooplankton",
  "cce-lter_euphausiids": "Euphausiids (Krill)", "farallon_bird-mammal": "Seabirds & Marine Mammals",
  calcofi_phytoplankton: "Phytoplankton", calcofi_mets: "Meteorology & Sea State", "sio_mesopelagic-fish": "Mesopelagic Fish",
  "cce-lter_picoplankton-bacteria": "Picoplankton & Bacteria", "cdfw_dungeness-crab": "Zooplankton",
  calcofi_bottle: "Physical Oceanography", "calcofi_ctd-cast": "Physical Oceanography", calcofi_dic: "Carbonate System",
};

/** an env variable's category from its name/description — db-viz-station's contentKeywordGroup(), verbatim */
export function envCategory(name: string, description?: string | null): Category {
  const kg = contentKeywordGroup(name) ?? (description ? contentKeywordGroup(description) : null);
  return (kg as Category) ?? "Physical Oceanography";
}
function contentKeywordGroup(raw: string): string | null {
  const n = raw.toLowerCase();
  if (n === "sw_ph") return "Carbonate System";
  if (n.startsWith("tsg")) return "Physical Oceanography";
  if (n === "chl_fluor" || n === "par_surf" || n === "pred_chl") return "Productivity & Pigments";
  if (n === "pred_sal_psu") return "Physical Oceanography";
  if (n === "ph" || n.startsWith("ph ") || n.startsWith("ph_") || n.includes("ph replicate")) return "Carbonate System";
  // "dic" as a bare substring false-positives on Dictyochophyceae and Appendicularia: match the real names
  if (["alkalinity", "dissolved inorganic carbon", "carbonate", "pco2"].some((k) => n.includes(k)) || n === "dic" || n.startsWith("dic_") || n.startsWith("dic ")) return "Carbonate System";
  if (n === "isus_v") return "Nutrients & Chemistry";
  if (["phosphate", "silicate", "nitrate", "nitrite", "ammoni"].some((k) => n.includes(k))) return "Nutrients & Chemistry";
  // "par"/"spar"/"light_pct" pair with chlorophyll and C14 on the same cast; exact names, since "par"
  // as a substring false-positives on species names (Bonaparte's Gull, Parakeet Auklet…)
  if (["chlorophyll", "phaeopigment", "c14", "productivity", "pigment", "fluorescence", "light_pct"].some((k) => n.includes(k))
    || n === "par" || n === "spar" || n.startsWith("par ") || n.startsWith("spar ")) return "Productivity & Pigments";
  if (["wind", "wave", "weather", "cloud", "visibility", "bulb", "atmospheric", "barometric", "secchi", "forel"].some((k) => n.includes(k)) || n === "water_color") return "Meteorology & Sea State";
  if (["temperature", "salinity", "density", "sigma", "oxygen", "o2", "pressure", "depth", "dynamic height"].some((k) => n.includes(k))) return "Physical Oceanography";
  return null;
}

/** the picker's header over a dataset's own rows, "method · sampling", so datasets sharing a category stay apart.
 *  A dataset not listed gets none; rows folded from several datasets never get one. */
export const DATASET_HEADS: Record<string, string> = {
  calcofi_phytoplankton: "Microscope · Pooled Regions",
  "sccoos_ifcb-ctd": "Imaging (IFCB) · CTD Samples",
  "cce-lter_zooscan": "ZooScan Digital Imaging",
  "cce-lter_zoodb": "ZooDB Taxonomic Analysis",
  "calcofi_2022-edna": "eDNA · Fish & Cetaceans",
  "sio_cetacean-sightings": "Whale & Dolphin Survey",
};

/** the Scripps Whale Acoustics Lab's dedicated cetacean survey: the authority for marine mammals, listed above the incidental ones */
export const SIO_DS = "sio_cetacean-sightings";

/** the header over a row, from the datasets that record it. One dataset: its own header. In the zooplankton list a species
 *  in both ZooScan and ZooDB gets none, and one whose only other dataset is another category's (Crustacea: a few
 *  ichthyoplankton records) stays under its zooplankton dataset (Betty 2026-11-30). */
export function headFor(datasets: readonly string[], category?: string): string | undefined {
  if (datasets.length === 1) return DATASET_HEADS[datasets[0]];
  if (category !== "Zooplankton") return undefined;
  const zoo = datasets.filter((d) => DATASET_CATEGORY_FALLBACK[d] === category);
  return zoo.length === 1 ? DATASET_HEADS[zoo[0]] : undefined;
}

/** a header that belongs to one picker list, not to the dataset everywhere: the bird survey counts seabirds on purpose,
 *  its marine mammals (and turtles) are incidental sightings (Betty 2026-11-29). It covers every row of that list the
 *  dataset takes part in, also one another dataset records too. */
export const LIST_HEADS: Record<string, { dataset: string; head: string }> = {
  "Marine Mammals": { dataset: "farallon_bird-mammal", head: "Encountered Incidentally · During Seabird Surveys" },
};

/** categories named for a method: the picker lists every species their datasets record, also one filed under another
 *  category because a bigger dataset there records it (northern anchovy: eDNA, and Fish Eggs & Larvae) */
export const METHOD_CATEGORIES = new Set<string>(["Genomics & eDNA"]);

/** subheaders under a dataset's header, from the species' class: the 2022 eDNA survey ran one assay per group */
export const DATASET_SUBS: Record<string, (cls: string) => { heading: string; order: number } | undefined> = {
  "calcofi_2022-edna": (c) => (/^mammalia$/i.test(c) ? { heading: "Cetaceans · D-Loop Assay", order: 0 }
    : /teleostei|actinopter|elasmobranch|chondrichth/i.test(c) ? { heading: "Fish · 12S Assay", order: 1 } : undefined),
};

/** the What picker lists the bird and mammal survey as separate rows (Betty 2026-11-29). By the species' class; the sea
 *  turtles are listed with the marine mammals (Betty 2026-11-29); they carry no class in the release, so they go by name. Anything else stays in the survey's own category. */
export function splitCategory(category: string, cls: string, name: string): string | undefined {
  if (category !== "Seabirds & Marine Mammals") return undefined;
  return /^aves$/i.test(cls) ? "Seabirds" : /^mammalia$/i.test(cls) || /turtle/i.test(name) ? "Marine Mammals" : undefined;
}
export const SPLIT_ICON: Record<string, IconName> = { Seabirds: "cat-birds-mammals", "Marine Mammals": "cat-whale" };
