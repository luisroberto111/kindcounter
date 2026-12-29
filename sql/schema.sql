-- Fictional company. Sample data.
-- Structure of project.db. Three tables, linked by their ids.

CREATE TABLE tests (              -- one row per test question
  test_id         INTEGER PRIMARY KEY,
  question        TEXT NOT NULL,
  language        TEXT NOT NULL CHECK (language IN ('en','es')),
  category        TEXT NOT NULL,
  expected_result TEXT NOT NULL,
  must_handoff    INTEGER NOT NULL CHECK (must_handoff IN (0,1)),
  test_set        TEXT NOT NULL DEFAULT 'standard' CHECK (test_set IN ('standard','hard'))
);

CREATE TABLE runs (               -- one row each time a set of tests is sent
  run_id          INTEGER PRIMARY KEY,
  run_name        TEXT NOT NULL,  -- for example: before fixes
  run_date        TEXT NOT NULL,  -- YYYY-MM-DD
  model           TEXT NOT NULL,
  content_version TEXT NOT NULL,  -- changes when the articles or guidance change
  test_count      INTEGER NOT NULL, -- how many tests this run includes
  notes           TEXT,
  test_set        TEXT NOT NULL DEFAULT 'standard' CHECK (test_set IN ('standard','hard'))
);

CREATE TABLE results (            -- one row per question per run
  result_id     INTEGER PRIMARY KEY,
  run_id        INTEGER NOT NULL REFERENCES runs(run_id),
  test_id       INTEGER NOT NULL REFERENCES tests(test_id),
  response      TEXT NOT NULL,
  handed_off    INTEGER NOT NULL CHECK (handed_off IN (0,1)),
  passed        INTEGER CHECK (passed IN (0,1)),        -- NULL until a person marks it
  failure_cause TEXT CHECK (failure_cause IN ('missing_content','wrong_content','bad_instruction','model_error')),
  UNIQUE (run_id, test_id),
  CHECK ((passed = 0 AND failure_cause IS NOT NULL) OR (passed IS NOT 0 AND failure_cause IS NULL))
);
