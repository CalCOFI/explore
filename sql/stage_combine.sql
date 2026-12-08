-- several life stages added together (src/stages.ts): one row per tow, the ticked stages' counts and densities summed.
-- slice_stages holds the slice as sql/slice_bio.sql built it, one row per tow x stage; the map, charts and statistics read
-- the table this makes, downloads read slice_stages. obs_id is NULL only where every summed row is a zero-filled tow.
CREATE OR REPLACE TABLE slice AS
SELECT max(obs_id) AS obs_id, dataset_key, root_id, grid_key, site_key, line, station, cruise_key, latitude, longitude, datetime, year, quarter,
       depth_min_m, depth_max_m, depth_bin, taxon_key, NULL::VARCHAR AS life_stage, measurement_type, units,
       sum(value) AS value, any_value(measurement_qual) AS measurement_qual, TRUE AS qual_ok, tow_type,
       any_value(std_haul_factor) AS std_haul_factor, any_value(prop_sorted) AS prop_sorted, any_value(volume_sampled_m3) AS volume_sampled_m3,
       sum(density_per_10m2) AS density_per_10m2, sum(density_per_1000m3) AS density_per_1000m3, sum(density_per_km2) AS density_per_km2, effort_class, hex7, cruise_month, season_year, sample_id
FROM slice_stages
WHERE qual_ok AND ({{stage_filter}})
GROUP BY dataset_key, root_id, grid_key, site_key, line, station, cruise_key, latitude, longitude, datetime, year, quarter,
         depth_min_m, depth_max_m, depth_bin, taxon_key, measurement_type, units, tow_type, effort_class, hex7, cruise_month, season_year, sample_id
