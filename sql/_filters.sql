-- shared filter fragment, inlined into every lens template by engine.ts as {{where}}.
-- every template filters on qual_ok, the year range (month-resolved, D20: {{ym0}}/{{ym1}} = year*100 + month;
-- a row without a datetime counts as mid-year so a whole-year range keeps it; the month is the CRUISE's (its median cast
-- month, slice column cruise_month), like the slice's year, so a January cruise's 31 December stations sit in its January —
-- explore#17), the season ({{quarter_filter}} is TRUE or quarter IN (...), the slice's quarter being the cruise's season,
-- 1 = DJF … 4 = SON), the depth band and — for bio — one life stage and one denominator
-- ({{val}} = density_per_10m2 | density_per_1000m3 | density_per_km2 | value).
-- {{zeros}} is TRUE (a sample without the species counts as 0, the default) or FALSE (only where found).
-- {{dataset_filter}} is TRUE or dataset_key IN (...) — the dataset pills (rule 4: the picker filters to datasets).
-- {{cruise_filter}} is TRUE or the cruises picked in When: cruise_key IN ('2025-04-33RL', …) (sqltpl.ts cruiseFilterSql).
-- {{area_filter}} is TRUE or the Area predicate (src/area.ts, explore#20): a station pattern, a lon/lat box or a region's
-- sample_spatial membership — on grid_key, latitude/longitude or root_id, never on a joined table's columns.
-- a NULL {{val}} is a row the chosen denominator cannot be derived for (e.g. manta tows per 10 m2):
-- it is excluded here and COUNTED per dataset by picker.sql for the pills (D8 rule 4).
qual_ok
  AND ({{zeros}} OR (obs_id IS NOT NULL AND value IS DISTINCT FROM 0))  -- zeros=0 (only where found): drop the zero-filled samples of slice_bio.sql and the 0s a dataset recorded itself
  AND COALESCE(year::INTEGER * 100 + COALESCE({{cruise_month}}, month(datetime)), year::INTEGER * 100 + 6) BETWEEN {{ym0}} AND {{ym1}}  -- year is a SMALLINT in the release: * 100 overflows INT16 without the cast
  AND {{quarter_filter}}
  AND (depth_bin IS NULL OR depth_bin BETWEEN {{d0}} AND {{d1}})
  AND ({{stage}} IS NULL OR life_stage = {{stage}})
  AND {{val}} IS NOT NULL
  AND {{dataset_filter}}
  AND {{area_filter}}
  AND {{cruise_filter}}
