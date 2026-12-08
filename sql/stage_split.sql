-- keep the slice's rows per life stage before sql/stage_combine.sql adds the ticked ones together
CREATE OR REPLACE TABLE slice_stages AS SELECT * FROM slice
