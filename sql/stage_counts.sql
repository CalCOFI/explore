-- the number beside each life stage box: the tows (samples) where the species was found at that stage, numbered stages
-- counted with their stage and a tow counted once
SELECT regexp_replace(life_stage, ' [CF][0-9]+$', '') AS stage, count(DISTINCT sample_id) AS n
FROM slice_stages
WHERE obs_id IS NOT NULL AND qual_ok AND life_stage IS NOT NULL
GROUP BY 1
