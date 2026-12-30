// the licence link and the provider's data sharing agreement (src/cite.ts): a dataset's `license_url` is either the
// licence's own page or, for the Farallon Institute's seabird and mammal survey, the agreement the data is shared under.
// The agreement is its own link on every citation surface — the Sources card, "Copy citation" and the zip's
// CITATION.md — and the licence chip then goes to the licence's page, never to the agreement.
import { describe, expect, it } from "vitest";
import { agreementUrl, citationMd, citationText, licenseUrl, LICENSE_URL } from "../src/cite";

const PDF = "https://oceanview.pfeg.noaa.gov/CalCOFI/app/resources/docs/Data_Sharing_Agreement_FarallonInstitute.pdf";
// license and license_url as release v2026.12.09 carries them (dataset.parquet); the names and citations are stand-ins
const farallon = { dataset_key: "farallon_bird-mammal", dataset_name: "Seabirds and mammals", license: "CC-BY-4.0", license_url: PDF, citation_main: "Citation one." };
const edna = { dataset_key: "calcofi_2022-edna", dataset_name: "eDNA 2022", license: "CC-BY-4.0", license_url: null, citation_main: "Citation two." };

describe("agreementUrl — a license_url that is a data sharing agreement", () => {
  it("the Farallon agreement", () => expect(agreementUrl(farallon)).toBe(PDF));
  it("matched on the word, whatever its case", () => expect(agreementUrl({ license_url: "https://example.org/docs/data-use-AGREEMENT.pdf" })).toBe("https://example.org/docs/data-use-AGREEMENT.pdf"));
  it("not a licence's own page, an empty field or a missing one", () => {
    expect(agreementUrl({ license_url: LICENSE_URL["CC-BY-4.0"] })).toBe("");
    expect(agreementUrl({ license_url: "  " })).toBe("");
    expect(agreementUrl(edna)).toBe("");
    expect(agreementUrl({})).toBe("");
  });
});

describe("licenseUrl — the licence's own page", () => {
  it("an agreement is never the licence link: the registry's page for the id stands in", () => expect(licenseUrl(farallon)).toBe(LICENSE_URL["CC-BY-4.0"]));
  it("the dataset's own license_url first", () => expect(licenseUrl({ license: "CC-BY-4.0", license_url: "https://example.org/terms" })).toBe("https://example.org/terms"));
  it("else the registry's page for a known id", () => { expect(licenseUrl(edna)).toBe(LICENSE_URL["CC-BY-4.0"]); expect(licenseUrl({ license: "CC0-1.0" })).toBe(LICENSE_URL["CC0-1.0"]); });
  it("nothing for an unknown id with no link, or an agreement with no known licence", () => {
    expect(licenseUrl({ license: "custom" })).toBe("");
    expect(licenseUrl({ license: "custom", license_url: PDF })).toBe("");
    expect(licenseUrl({})).toBe("");
  });
});

describe("the agreement leaves with the data", () => {
  it("CITATION.md (the zip): its own line under the licence", () => {
    const md = citationMd(farallon);
    expect(md).toContain(`License: CC-BY-4.0  \nData sharing agreement: ${PDF}  \n`);
    expect(md.endsWith("Page: https://calcofi.io/datasets/farallon_bird-mammal/\n")).toBe(true);
  });
  it("CITATION.md: no such line for a dataset without one, and the block is otherwise as it was", () => {
    expect(citationMd(edna)).toBe("## eDNA 2022 (`calcofi_2022-edna`)\n\nCitation two.\n\nLicense: CC-BY-4.0  \nPage: https://calcofi.io/datasets/calcofi_2022-edna/\n");
  });
  it("Copy citation: the licence's page and the agreement, each once", () => {
    const t = citationText(farallon);
    expect(t).toContain(`Licence: CC BY 4.0 (${LICENSE_URL["CC-BY-4.0"]})`);
    expect(t).toContain(`Data sharing agreement: ${PDF}`);
    expect(t.split(PDF)).toHaveLength(2);
    expect(citationText(edna)).not.toContain("agreement");
  });
});

it("an access date reads as a date however DuckDB hands it over (it was printed as 1797724800)", async () => {
  const { day } = await import("../src/cite");
  for (const v of [1797724800000, 1797724800000n, new Date(1797724800000), "2026-12-20", "2026-12-20T00:00:00Z"]) expect(day(v)).toBe("2026-12-20");
});
