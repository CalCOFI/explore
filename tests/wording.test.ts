import { describe, expect, it } from "vitest";
import { sampleWords, sampleKind, sampleNoun } from "../src/wording";

describe("sample wording", () => {
  it("picks the words and the unit from the dataset", () => {
    expect(sampleKind(["farallon_bird-mammal"])).toBe("sighting");
    expect(sampleKind(["calcofi_2022-edna"])).toBe("presence");
    expect(sampleKind(["swfsc_ichthyo"])).toBe("catch");
    expect(sampleKind(["calcofi_2022-edna", "farallon_bird-mammal"])).toBe("catch");
    expect(sampleNoun(["farallon_bird-mammal"])).toBe("transect");
    expect(sampleNoun(["calcofi_2022-edna"])).toBe("water sample");
    expect(sampleNoun(["swfsc_ichthyo"])).toBe("tow");
    expect(sampleNoun(["sio_mesopelagic-fish"])).toBe("trawl");
    expect(sampleNoun(["swfsc_cufes"])).toBe("pump sample");
    expect(sampleNoun(["swfsc_ichthyo", "farallon_bird-mammal"])).toBe("sample");
    expect(sampleNoun([])).toBe("tow");
  });
  it("counts the unit, in the singular for one", () => {
    expect(sampleWords("catch", "tow").count(40)).toBe("40 tows");
    expect(sampleWords("catch", "tow").count(1)).toBe("1 tow");
    expect(sampleWords("sighting", "transect").count(52780)).toBe(`${(52780).toLocaleString()} transects`);
  });
  it("says what each half of the split is, and that zeros are counted", () => {
    expect(sampleWords("catch", "tow").split(17, 23)).toBe("17 caught it · 23 did not (counted as 0)");
    expect(sampleWords("sighting", "transect").split(74, 34320)).toBe(`74 had sightings · ${(34320).toLocaleString()} had none (counted as 0)`);
    expect(sampleWords("presence", "water sample").split(28, 19)).toBe("28 had a detection · 19 had none (counted as 0)");
  });
  it("says what is left out when zeros are", () => {
    expect(sampleWords("catch", "tow").only(23)).toBe("that caught it · 23 left out");
    expect(sampleWords("sighting", "transect").only(5)).toBe("that had sightings · 5 left out");
  });
  it("names the unit in the empty-map line and the tip", () => {
    expect(sampleWords("catch", "tow").empty(3)).toBe("3 tows, and every one came up empty for it.");
    expect(sampleWords("sighting", "transect").empty(1)).toBe("1 transect, none that had sightings.");
    expect(sampleWords("catch", "tow").tip).toContain("On: every tow taken counts");
  });
});
