import { describe, expect, it } from "vitest";
import { eggLarvaValue, fitEggLarva, foundRow, isEggLarva, isMultiStage, normalizeStage, stageGroups, stageMatches, stageSql, stageValue, stageWords, tickedStages } from "../src/stages";

const G = ["juvenile", "adult", "furcilia", "calyptopis", "damaged", "larvae"];

describe("life stages ticked together", () => {
  it("is the krill dataset only", () => {
    expect(isMultiStage([{ dataset_key: "cce-lter_euphausiids" }])).toBe(true);
    expect(isMultiStage([{ dataset_key: "cce-lter_euphausiids" }, { dataset_key: "swfsc_ichthyo" }])).toBe(false);
    expect(isMultiStage([])).toBe(false);
  });
  it("folds the numbered stages into their stage, in a fixed order", () => {
    expect(stageGroups(["adult", "furcilia F3", "calyptopis C1", "juvenile", "furcilia", "larvae", "damaged", "adult", null])).toEqual(G);
  });
  it("matches ticked stages, numbered ones included", () => {
    expect(stageMatches("furcilia F3", "adult,furcilia")).toBe(true);
    expect(stageMatches("juvenile", "adult,furcilia")).toBe(false);
    expect(stageMatches("juvenile", "all")).toBe(true);
    expect(stageMatches("juvenile", "none")).toBe(false);
    expect(stageMatches(null, null)).toBe(true);
  });
  it("writes the link value", () => {
    expect(stageValue(G, G)).toBe("all");
    expect(stageValue([], G)).toBe("none");
    expect(stageValue(["furcilia", "adult"], G)).toBe("adult,furcilia");
    expect(tickedStages("adult,furcilia", G)).toEqual(["adult", "furcilia"]);
  });
  it("opens on every stage, and reads an old link", () => {
    expect(normalizeStage(null, G)).toBe("all");
    expect(normalizeStage("juvenile", G)).toBe("juvenile");
    expect(normalizeStage("furcilia F3", G)).toBe("furcilia");
    expect(normalizeStage("egg", G)).toBe("all");
    expect(normalizeStage("none", G)).toBe("none");
  });
  it("makes the SQL and the words", () => {
    expect(stageSql("all")).toBe("TRUE");
    expect(stageSql("none")).toBe("FALSE");
    expect(stageSql("adult,furcilia")).toBe("regexp_replace(life_stage, ' [CF][0-9]+$', '') IN ('adult', 'furcilia')");
    expect(stageWords("all")).toBe("all life stages");
    expect(stageWords("adult,furcilia")).toBe("adult, furcilia");
  });
});

describe("fish eggs and larvae ticked together", () => {
  const row = (life_stage: string | null, dataset_key = "swfsc_ichthyo") => ({ dataset_key, life_stage });
  it("is a pick that records egg and larva only", () => {
    expect(isEggLarva([row("egg"), row("larva"), row(null, "calcofi_2022-edna")])).toBe(true);
    expect(isEggLarva([row("larva")])).toBe(true);
    expect(isEggLarva([row("adult"), row("larva")])).toBe(false);
    expect(isEggLarva([row(null)])).toBe(false);
    expect(isEggLarva([row("larva", "cce-lter_euphausiids")])).toBe(false);
  });
  it("writes the link value", () => {
    expect(eggLarvaValue(["larva", "egg"])).toBe("egg,larva");
    expect(eggLarvaValue(["larva"])).toBe("larva");
    expect(eggLarvaValue([])).toBe("none");
    expect(stageWords("egg,larva")).toBe("egg or larva");
    expect(stageSql("egg,larva")).toBe("regexp_replace(life_stage, ' [CF][0-9]+$', '') IN ('egg', 'larva')");
  });
  it("fits a link to the stages in view", () => {
    const have = new Set<string | null>(["egg", "larva"]);
    expect(fitEggLarva("egg,larva", have)).toBe("egg,larva");
    expect(fitEggLarva("all", have)).toBe("egg,larva");
    expect(fitEggLarva("egg,larva", new Set(["egg"]))).toBe("egg");
    expect(fitEggLarva("none", have)).toBe("none");
    expect(fitEggLarva(null, have)).toBe(null);
    expect(fitEggLarva("egg", new Set(["larva"]))).toBe(null);
  });
  it("reads a place as found or not, never a number", () => {
    expect(foundRow({ n_found: 3, mean: 0.4, med: 0 })).toEqual({ n_found: 3, mean: 1, med: 1 });
    expect(foundRow({ n_found: 0, mean: 0, med: 0, lo: 0, hi: 0 })).toEqual({ n_found: 0, mean: 0, med: 0, lo: 0, hi: 0 });
    expect(foundRow({ mean: 0.5, med: 0.5 }).mean).toBe(1);
  });
});
