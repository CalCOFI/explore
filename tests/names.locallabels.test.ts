import { describe, expect, it } from "vitest";
import { withLocalLabels } from "../src/names";

// explore#38: a dataset-local taxon key has no name in `taxon`; its label is the source's (dataset_taxon)
describe("withLocalLabels", () => {
  const rows = [
    { taxon_key: "cce-lter_zooscan:13", scientific_name: null, common_name: null },
    { taxon_key: "worms:1080", scientific_name: "Copepoda", common_name: null },
    { taxon_key: "calcofi_phytoplankton:218", scientific_name: null, common_name: null },
  ];
  const labels = [
    { taxon_key: "cce-lter_zooscan:13", ds_label: " eggs " },
    { taxon_key: "worms:1080", ds_label: "copepoda_others" },
    { taxon_key: "calcofi_phytoplankton:218", ds_label: "" },
  ];
  const out = withLocalLabels(rows, labels);
  it("labels a local key with the source's class name, trimmed", () => expect(out[0].ds_label).toBe("eggs"));
  it("never labels an authority key", () => expect("ds_label" in out[1]).toBe(false));
  it("leaves a local key with an empty label unlabelled", () => expect("ds_label" in out[2]).toBe(false));
  it("changes no name column", () => expect(out[0].common_name).toBeNull());
});
