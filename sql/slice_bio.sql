-- the working slice: one taxon of the bio realm (release object obs_bio; same columns as obs_env), zero-filled.
-- a positive-only dataset (no zero-valued row anywhere in the release: ichthyo, euphausiids, bird-mammal,
-- mesopelagic-fish) records a tow only when it caught the taxon, so its "mean per 10 m2" was the mean over
-- POSITIVE tows and a surveyed year with no catch drew like a year with no survey. here every tow such a
-- dataset sampled (a root sample with >= 1 row of any taxon; the effort it can standardize by is what its
-- rows carry) gets a zero row per life stage the dataset records this taxon at, unless it has a row already.
-- a dataset that ships its own zeros (cufes, zooscan, zoodb, phyllosoma) is left as it is. zero rows have
-- obs_id NULL and qual_ok TRUE; every template counts n = count(obs_id) (records) and n_samples = nets (sample_id), so the
-- counts shown stay the records and only the statistics (mean, se, median) see the zeros.
-- THE ZERO IS PER NET (Betty 2026-11-11; confirmed by Ben 2026-11-16): {{net_key}} is the dataset's own sample (sample_key — one
-- net of a station visit; root_id on a release without it). A station visit (root_id) often holds 2–3 ichthyo nets, and
-- the zero used to be one per visit: a visit's empty second net was never a 0 (means too high), and a visit whose nets
-- were sorted for eggs only still got a larva 0 (too low). Now each net gets a 0 for a life stage only when that net
-- recorded that stage for some taxon — proof it was sorted for it. A net with no record at all is not in the data, so
-- it is never zero-filled. Catches were always per net, so zeros and catches are now the same unit.
-- sample_id is that unit on every row (catches and zeros alike, as VARCHAR): what the templates count as a SAMPLE
-- (n_samples, n_found = count(DISTINCT sample_id)), so the counts beside a mean count the nets the mean divides by,
-- never the visits (2026-11-16: "found in 5,817 of 49,208 samples" counted visits under a mean over 52,780 nets).
-- slice_env.sql / slice_cast.sql set it to the cast (root_id), so water counts are what they were.
-- site_key rides along (same column set as slice_env.sql) so a template shared by both realms can name it; it is
-- NULL for datasets with no station (cufes, bird-mammal, phytoplankton). line / station stay the grid cell's here.
-- year / quarter / cruise_month / season_year are the CRUISE's, as in slice_env.sql: the median cast month from the
-- release's cruise table ({{cruise_src}}), the key's YYYY-MM where it lacks one, the row's own column on a bad key (explore#17).
-- EMPTY TRANSECTS (farallon_bird-mammal only): the release's obs_bio holds a transect only when a bird or mammal was recorded on it, but its
-- sample_root holds every transect of the Farallon Institute's transect log (effort). tow_empty adds the ones with nothing recorded, on the cruises
-- that have records at all, so their zero counts toward the mean, the found share and the sample counts (the app had ~53% of the transects).
-- A cruise with no record (2021: 956 transects, the provider's ERDDAP has no observations for it; the autumn 2022 cruise) gets no zeros.
-- SHORT TRANSECTS (farallon_bird-mammal only): a transect under 1 km is left out, observed or empty — the Farallon Institute's own routine
-- exclusion (their reply of 2026-12-01; 274 of 64,421). Longer ones stay, the 87 over 9 km too. The length is the transect's transect_length ({{area_src}}: length_km);
-- without the log loaded no transect is dropped.
-- density_per_km2 (seabird and mammal transects only): count ÷ the transect's surveyed area, from the Farallon Institute transect log
-- ({{area_src}}: gis_key, area_km2 = length_km x width_km; the release's sample_measurement transect_area / transect_length). The key is the last part of sample_id
-- (farallon_bird-mammal:transect:CAC19870503F56). NULL for every other dataset and for a transect with no area.
CREATE OR REPLACE TABLE slice AS
WITH pos AS (
  SELECT obs_id, dataset_key, root_id, grid_key, site_key,
         regexp_extract(grid_key, 'ln([0-9.]+)', 1)::DOUBLE AS line, regexp_extract(grid_key, 'st(-?[0-9.]+)', 1)::DOUBLE AS station,
         cruise_key, latitude, longitude, datetime, COALESCE(COALESCE(year(cz.date_median), {{key_year}}), year)::SMALLINT AS year, COALESCE((CASE WHEN COALESCE(cz.month_median, {{key_month}}) IN (12, 1, 2) THEN 1 WHEN COALESCE(cz.month_median, {{key_month}}) IN (3, 4, 5) THEN 2 WHEN COALESCE(cz.month_median, {{key_month}}) IN (6, 7, 8) THEN 3 WHEN COALESCE(cz.month_median, {{key_month}}) IN (9, 10, 11) THEN 4 END), quarter)::TINYINT AS quarter,
         depth_min_m, depth_max_m, depth_bin,
         taxon_key, life_stage, measurement_type, units, value, measurement_qual, qual_ok,
         tow_type, std_haul_factor, prop_sorted, volume_sampled_m3, density_per_10m2, density_per_1000m3,
         CASE WHEN fa.area_km2 > 0 THEN o.value / fa.area_km2 END AS density_per_km2, effort_class, hex7,
         COALESCE(cz.month_median, {{key_month}})::TINYINT AS cruise_month, (CASE WHEN COALESCE(cz.month_median, {{key_month}}) = 12 THEN COALESCE(year(cz.date_median), {{key_year}}) + 1 ELSE COALESCE(year(cz.date_median), {{key_year}}) END)::SMALLINT AS season_year,
         o.{{net_key}}::VARCHAR AS sample_id
  FROM {{src}} o LEFT JOIN {{cruise_src}} cz USING (cruise_key)
  LEFT JOIN {{area_src}} fa ON fa.gis_key = CASE WHEN o.dataset_key = 'farallon_bird-mammal' THEN split_part(o.{{net_key}}::VARCHAR, ':', 3) END
  WHERE taxon_key = {{taxon}} AND COALESCE(fa.length_km, 99) >= 1),
positive_only AS (
  SELECT dataset_key FROM {{src}}
  WHERE dataset_key IN (SELECT DISTINCT dataset_key FROM pos)
  GROUP BY dataset_key HAVING count(*) FILTER (WHERE value = 0) = 0),
tow_obs AS (
  SELECT dataset_key, o.{{net_key}} AS net, any_value(root_id) AS root_id, any_value(grid_key) AS grid_key, any_value(site_key) AS site_key, any_value(cruise_key) AS cruise_key,
         any_value(latitude) AS latitude, any_value(longitude) AS longitude, any_value(datetime) AS datetime,
         any_value(COALESCE(COALESCE(year(cz.date_median), {{key_year}}), year))::SMALLINT AS year, any_value(COALESCE((CASE WHEN COALESCE(cz.month_median, {{key_month}}) IN (12, 1, 2) THEN 1 WHEN COALESCE(cz.month_median, {{key_month}}) IN (3, 4, 5) THEN 2 WHEN COALESCE(cz.month_median, {{key_month}}) IN (6, 7, 8) THEN 3 WHEN COALESCE(cz.month_median, {{key_month}}) IN (9, 10, 11) THEN 4 END), quarter))::TINYINT AS quarter, any_value(depth_min_m) AS depth_min_m,
         any_value(depth_max_m) AS depth_max_m, any_value(depth_bin) AS depth_bin, any_value(tow_type) AS tow_type,
         any_value(effort_class) AS effort_class, any_value(hex7) AS hex7,
         any_value(COALESCE(cz.month_median, {{key_month}}))::TINYINT AS cruise_month, any_value((CASE WHEN COALESCE(cz.month_median, {{key_month}}) = 12 THEN COALESCE(year(cz.date_median), {{key_year}}) + 1 ELSE COALESCE(year(cz.date_median), {{key_year}}) END))::SMALLINT AS season_year,
         bool_or(density_per_10m2 IS NOT NULL) AS has_10m2, bool_or(density_per_1000m3 IS NOT NULL) AS has_1000m3, bool_or(fa.area_km2 > 0) AS has_km2,
         list(DISTINCT life_stage) AS stages
  FROM {{src}} o LEFT JOIN {{cruise_src}} cz USING (cruise_key)
  LEFT JOIN {{area_src}} fa ON fa.gis_key = CASE WHEN o.dataset_key = 'farallon_bird-mammal' THEN split_part(o.{{net_key}}::VARCHAR, ':', 3) END
  WHERE dataset_key IN (SELECT dataset_key FROM positive_only) AND COALESCE(fa.length_km, 99) >= 1
  GROUP BY dataset_key, o.{{net_key}}),
tow_empty AS (  -- the transects with no bird or mammal at all: in sample_root (the transect log) but with no row in obs_bio, so no tow above
  SELECT r.dataset_key, {{root_net}} AS net, r.root_id, r.grid_key, NULL::VARCHAR AS site_key, r.cruise_key, r.latitude, r.longitude, r.datetime,
         COALESCE(COALESCE(year(cz.date_median), {{key_year}}), year(r.datetime))::SMALLINT AS year,
         COALESCE((CASE WHEN COALESCE(cz.month_median, {{key_month}}) IN (12, 1, 2) THEN 1 WHEN COALESCE(cz.month_median, {{key_month}}) IN (3, 4, 5) THEN 2 WHEN COALESCE(cz.month_median, {{key_month}}) IN (6, 7, 8) THEN 3 WHEN COALESCE(cz.month_median, {{key_month}}) IN (9, 10, 11) THEN 4 END),
                  (CASE WHEN month(r.datetime) IN (12, 1, 2) THEN 1 WHEN month(r.datetime) IN (3, 4, 5) THEN 2 WHEN month(r.datetime) IN (6, 7, 8) THEN 3 WHEN month(r.datetime) IN (9, 10, 11) THEN 4 END))::TINYINT AS quarter,
         0.0 AS depth_min_m, 0.0 AS depth_max_m, 0 AS depth_bin, NULL::VARCHAR AS tow_type, 'raw_count_no_effort' AS effort_class, {{root_hex7}} AS hex7,
         COALESCE(cz.month_median, {{key_month}})::TINYINT AS cruise_month, (CASE WHEN COALESCE(cz.month_median, {{key_month}}) = 12 THEN COALESCE(year(cz.date_median), {{key_year}}) + 1 ELSE COALESCE(year(cz.date_median), {{key_year}}) END)::SMALLINT AS season_year,
         FALSE AS has_10m2, FALSE AS has_1000m3, COALESCE(fa.area_km2 > 0, FALSE) AS has_km2, CAST([] AS VARCHAR[]) AS stages
  FROM {{root_src}} r LEFT JOIN {{cruise_src}} cz USING (cruise_key)
  LEFT JOIN {{area_src}} fa ON fa.gis_key = split_part(r.root_sample_key, ':', 3)
  WHERE r.dataset_key = 'farallon_bird-mammal' AND r.dataset_key IN (SELECT dataset_key FROM positive_only)
    AND COALESCE(fa.length_km, 99) >= 1
    AND r.cruise_key IN (SELECT DISTINCT cruise_key FROM {{src}} WHERE dataset_key = 'farallon_bird-mammal')  -- a cruise whose birds were never loaded (2021, late 2022) is no-data, not a run of zeros
    AND NOT EXISTS (SELECT 1 FROM tow_obs x WHERE x.dataset_key = r.dataset_key AND x.root_id = r.root_id)),
tow AS (SELECT * FROM tow_obs UNION ALL BY NAME SELECT * FROM tow_empty),
stage AS (
  SELECT dataset_key, life_stage, any_value(measurement_type) AS measurement_type, any_value(units) AS units
  FROM pos GROUP BY dataset_key, life_stage)
SELECT * FROM pos
UNION ALL
SELECT NULL AS obs_id, t.dataset_key, t.root_id, t.grid_key, t.site_key,
       regexp_extract(t.grid_key, 'ln([0-9.]+)', 1)::DOUBLE AS line, regexp_extract(t.grid_key, 'st(-?[0-9.]+)', 1)::DOUBLE AS station,
       t.cruise_key, t.latitude, t.longitude, t.datetime, t.year, t.quarter, t.depth_min_m, t.depth_max_m, t.depth_bin,
       {{taxon}} AS taxon_key, s.life_stage, s.measurement_type, s.units, 0.0 AS value, NULL AS measurement_qual, TRUE AS qual_ok,
       t.tow_type, NULL AS std_haul_factor, NULL AS prop_sorted, NULL AS volume_sampled_m3,
       CASE WHEN t.has_10m2 THEN 0.0 END AS density_per_10m2, CASE WHEN t.has_1000m3 THEN 0.0 END AS density_per_1000m3,
       CASE WHEN t.has_km2 THEN 0.0 END AS density_per_km2, t.effort_class, t.hex7,
       t.cruise_month, t.season_year, t.net::VARCHAR AS sample_id
FROM tow t JOIN stage s USING (dataset_key)
WHERE (s.life_stage IS NULL OR list_contains(t.stages, s.life_stage))
  AND NOT EXISTS (SELECT 1 FROM {{src}} p WHERE p.taxon_key = {{taxon}} AND p.dataset_key = t.dataset_key AND p.{{net_key}} = t.net
                  AND p.life_stage IS NOT DISTINCT FROM s.life_stage)
