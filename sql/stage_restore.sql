-- back to one life stage (src/stages.ts): the slice as sql/slice_bio.sql built it
CREATE OR REPLACE TABLE slice AS SELECT * FROM slice_stages
