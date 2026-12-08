-- fish eggs and larvae ticked together (src/stages.ts): never added up. One row per sample, value 1 where either stage was
-- found and 0 where neither was; slice_stages keeps the rows per stage, which the downloads read. obs_id is NULL only
-- where every row of the sample is a zero-filled tow.
CREATE OR REPLACE TABLE slice AS
SELECT max(obs_id) AS obs_id, dataset_key, any_value(root_id) AS root_id, any_value(grid_key) AS grid_key, any_value(site_key) AS site_key,
       any_value(line) AS line, any_value(station) AS station, any_value(cruise_key) AS cruise_key, any_value(latitude) AS latitude,
       any_value(longitude) AS longitude, any_value(datetime) AS datetime, any_value(year) AS year, any_value(quarter) AS quarter,
       any_value(depth_min_m) AS depth_min_m, any_value(depth_max_m) AS depth_max_m, depth_bin, taxon_key, NULL::VARCHAR AS life_stage,
       'presence' AS measurement_type, 'presence' AS units,
       max(CASE WHEN obs_id IS NOT NULL AND value IS DISTINCT FROM 0 THEN 1.0 ELSE 0.0 END) AS value,
       any_value(measurement_qual) AS measurement_qual, TRUE AS qual_ok, any_value(tow_type) AS tow_type,
       any_value(std_haul_factor) AS std_haul_factor, any_value(prop_sorted) AS prop_sorted, any_value(volume_sampled_m3) AS volume_sampled_m3,
       NULL::DOUBLE AS density_per_10m2, NULL::DOUBLE AS density_per_1000m3, NULL::DOUBLE AS density_per_km2, any_value(effort_class) AS effort_class,
       any_value(hex7) AS hex7, any_value(cruise_month) AS cruise_month, any_value(season_year) AS season_year, sample_id
FROM slice_stages
WHERE qual_ok AND ({{stage_filter}})
GROUP BY dataset_key, sample_id, depth_bin, taxon_key
