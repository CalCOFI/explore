// the Refine panel's number boxes and year steps (explore#26, #27) — src/ranges.ts
import { describe, expect, it } from "vitest";
import { commitNum, coversData, ordered, stepYears, yearComplete, yearsEdited, yearsInData, yearsNote, yearsOfData, snaps } from "../src/ranges";
import { parseYears } from "../src/state";

describe("commitNum — what a number box commits", () => {
  it("a cleared or half-typed box commits nothing (#26: it stored 0, then showed 01973)", () => {
    expect(commitNum("", 1949, 2026)).toBeNull();
    expect(commitNum("-", 1949, 2026)).toBeNull();
    expect(commitNum("1e", 1949, 2026)).toBeNull();
  });
  it("a leading zero is read as the year", () => expect(commitNum("01973", 1949, 2026)).toBe(1973));
  it("clamps to the record", () => { expect(commitNum("1900", 1949, 2026)).toBe(1949); expect(commitNum("3000", 1949, 2026)).toBe(2026); });
  it("snaps a depth to its 10 m step", () => { expect(commitNum("47", 0, 490, 10)).toBe(50); expect(commitNum("0", 0, 490, 10)).toBe(0); });
});

describe("yearComplete — when a year box queries while typing", () => {
  it("not on the way to a year", () => ["1", "19", "197", "0197"].forEach((t) => expect(yearComplete(t, 1949, 2026)).toBe(false)));
  it("on a whole year in the record", () => expect(yearComplete("1973", 1949, 2026)).toBe(true));
  it("not on a four-digit year outside it", () => expect(yearComplete("1900", 1949, 2026)).toBe(false));
});

describe("ordered", () => it("swaps a reversed pair", () => { expect(ordered(1990, 1980)).toEqual([1980, 1990]); expect(ordered(1980, 1990)).toEqual([1980, 1990]); }));

describe("stepYears — ‹ › by the window's own width (#27)", () => {
  it("a single year steps one year", () => { expect(stepYears([1973, 1973], 1, 1949, 2026)).toEqual([1974, 1974]); expect(stepYears([1973, 1973], -1, 1949, 2026)).toEqual([1972, 1972]); });
  it("a range steps by its width", () => { expect(stepYears([1974, 1987], 1, 1949, 2026)).toEqual([1988, 2001]); expect(stepYears([1988, 2001], -1, 1949, 2026)).toEqual([1974, 1987]); });
  it("the last step ends on the record's edge, keeping the width", () => { expect(stepYears([2010, 2019], 1, 1949, 2026)).toEqual([2017, 2026]); expect(stepYears([1950, 1959], -1, 1949, 2026)).toEqual([1949, 1958]); });
  it("null at the edge", () => { expect(stepYears([2026, 2026], 1, 1949, 2026)).toBeNull(); expect(stepYears([1949, 1960], -1, 1949, 2026)).toBeNull(); });
});

describe("parseYears — a shared link's years=", () => {
  it("a single year reopens as that year, not all years (years=1973-1973)", () => expect(parseYears("1973-1973")).toEqual({ years: [1973, 1973], months: null }));
  it("a range, either order", () => { expect(parseYears("1974-1987").years).toEqual([1974, 1987]); expect(parseYears("1987-1974").years).toEqual([1974, 1987]); });
  it("month-resolved", () => expect(parseYears("2015-04:2016-10")).toEqual({ years: [2015, 2016], months: [4, 10] }));
});

describe("yearsInData — the year boxes stay inside the picked data's years", () => {
  it("cuts a wider window to the data", () => expect(yearsInData([2019, 2023], [2022, 2022])).toEqual([2022, 2022]));
  it("leaves a window inside the data alone", () => expect(yearsInData([1990, 2000], [1951, 2023])).toEqual([1990, 2000]));
  it("keeps a window that misses the data, so the filter still reads", () => expect(yearsInData([1990, 2000], [2022, 2022])).toEqual([1990, 2000]));
  it("changes nothing before the data's years are known", () => expect(yearsInData([1949, 2023], null)).toEqual([1949, 2023]));
  it("a typed year outside the data lands on the nearest one in it", () => expect(commitNum("2019", 2022, 2022)).toBe(2022));
});

describe("yearsNote — why the year boxes stop where they do", () => {
  it("one year", () => expect(yearsNote([2022, 2022])).toBe("This selection has data from 2022 only"));
  it("a range", () => expect(yearsNote([1951, 2023])).toBe("This selection has data from 1951 to 2023"));
  it("nothing until the years are known", () => { expect(yearsNote(null)).toBeNull(); expect(yearsNote(null, true)).toBeNull(); });
  // zeros counted: the span is the years SAMPLED, so the line must not claim data only where the species was found
  it("the years sampled, where a sample without the species counts as 0", () => {
    expect(yearsNote([1951, 2023], true)).toBe("This selection was sampled from 1951 to 2023");
    expect(yearsNote([2022, 2022], true)).toBe("This selection was sampled in 2022 only");
  });
});

// which years the boxes take (owner decision on review finding 64-4, 2026-12-15): a species caught only in 1998–2003 of a
// survey that ran 1951–2023 was sampled, and counted as 0, in every other year — with zeros counted those years are data
describe("yearsOfData — the years the boxes take", () => {
  // sql/years.sql rows: n = records, n_samples = samples (the zero-filled ones included when zeros are counted)
  const filled = [{ year: 1951, n: 0, n_samples: 40 }, { year: 1998, n: 3, n_samples: 52 }, { year: 2003, n: 1, n_samples: 48 }, { year: 2023, n: 0, n_samples: 31 }];
  it("zeros counted: every year sampled, found or not", () => expect(yearsOfData(filled, true)).toEqual([1951, 2023]));
  it("zeros left out: only the years with a record (the same query returns only those rows)", () => {
    const found = filled.filter((r) => r.n > 0).map((r) => ({ ...r, n_samples: r.n }));
    expect(yearsOfData(found, false)).toEqual([1998, 2003]);
    expect(yearsOfData(filled, false)).toEqual([1998, 2003]);
  });
  it("one year of data, and none", () => {
    expect(yearsOfData([{ year: 2022, n: 28, n_samples: 28 }], false)).toEqual([2022, 2022]);
    expect(yearsOfData([], true)).toBeNull();
    expect(yearsOfData([{ year: 2022, n: 0, n_samples: 0 }], true)).toBeNull();
  });
  it("a water variable (zeros are never filled): the years with a cast", () => {
    expect(yearsOfData([{ year: 1949, n: 120, n_samples: 12 }, { year: 2023, n: 80, n_samples: 9 }], true)).toEqual([1949, 2023]);
  });
});

// the boxes and the slider read the stored window CUT to the data's years; what an edit stores is the edit, never the cut
describe("yearsEdited — a slider handle that did not move keeps the stored bound", () => {
  // stored 1990–2023 over data 1985–2010: the slider draws 1990–2010
  const stored: [number, number] = [1990, 2023], data: [number, number] = [1985, 2010], shown = yearsInData(stored, data);
  it("the first handle moved: the last year stays 2023, not the 2010 drawn", () => expect(yearsEdited([1995, 2010], shown, stored, data)).toEqual([1995, 2023]));
  it("the last handle moved: it is the edit", () => expect(yearsEdited([1990, 2005], shown, stored, data)).toEqual([1990, 2005]));
  it("both moved", () => expect(yearsEdited([1992, 2004], shown, stored, data)).toEqual([1992, 2004]));
  it("neither moved: the stored window, unchanged", () => expect(yearsEdited([1990, 2010], shown, stored, data)).toEqual([1990, 2023]));
  it("no window set (all years over the data's span): the unmoved end stays open", () => {
    const all: [number, number] = [1949, 2023];
    expect(yearsEdited([1995, 2010], yearsInData(all, data), all, data)).toEqual([1995, 2023]);
    expect(yearsEdited([1985, 2000], yearsInData(all, data), all, data)).toEqual([1949, 2000]);
  });
  it("a window that misses the data: the handles sit at the data's edge, and the one left there keeps its stored year", () => {
    const old: [number, number] = [1960, 1970];
    expect(yearsInData(old, data)).toEqual(old);
    expect(yearsEdited([1985, 1992], old, old, data)).toEqual([1960, 1992]);
  });
});

describe("coversData — a window over every year of the data is no filter", () => {
  it("the data's own span, or wider", () => { expect(coversData([2022, 2022], [2022, 2022])).toBe(true); expect(coversData([1949, 2023], [1985, 2010])).toBe(true); expect(coversData([1985, 2010], [1985, 2010])).toBe(true); });
  it("not a window that leaves a year out", () => { expect(coversData([1986, 2010], [1985, 2010])).toBe(false); expect(coversData([1985, 2009], [1985, 2010])).toBe(false); });
  // the arrows of a one-year dataset used to store years=2022-2022, a filter that followed the person to the next pick
  it("one year of data: its single year is the whole record", () => expect(coversData(ordered(2022, 2022), [2022, 2022])).toBe(true));
});

describe("snaps — when the note shows", () => {
  it("a year outside the data", () => { expect(snaps("2019", 2022, 2022)).toBe(true); expect(snaps("2030", 1951, 2023)).toBe(true); });
  it("not for a year inside it, or text that is no year yet", () => { expect(snaps("2022", 2022, 2022)).toBe(false); expect(snaps("1990", 1951, 2023)).toBe(false); expect(snaps("", 2022, 2022)).toBe(false); });
});
