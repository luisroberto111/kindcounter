-- Fictional company. Sample data.
-- These queries feed the "AI performance" page. They read the saved test results in project.db.

-- 1. What share of the tests passed in each run?
-- A pass is saved as 1 and a fail as 0, so the sum counts the passes and the average is the share.
SELECT runs.run_name, COUNT(*) AS tests, SUM(results.passed) AS passed, ROUND(100.0 * AVG(results.passed), 1) AS percent_passed
FROM results
JOIN runs ON runs.run_id = results.run_id
GROUP BY runs.run_id;

-- 2. Why did tests fail?
-- Keeps only the failed tests, then counts them by cause.
SELECT failure_cause, COUNT(*) AS failures
FROM results
WHERE passed = 0
GROUP BY failure_cause
ORDER BY failures DESC;

-- 3. Does the agent do equally well in English and Spanish?
-- Compares the languages in the two runs of the same 20 tests.
SELECT runs.run_name, tests.language, COUNT(*) AS tests, SUM(results.passed) AS passed
FROM results
JOIN tests ON tests.test_id = results.test_id
JOIN runs ON runs.run_id = results.run_id
WHERE runs.test_set = 'standard'
GROUP BY runs.run_id, tests.language;

-- 4. Did every customer who needed a person reach one?
-- Of the tests that need a person, counts how many the agent did not hand off.
SELECT runs.run_name, COUNT(*) AS needed_a_person, SUM(results.handed_off = 0) AS missed
FROM results
JOIN tests ON tests.test_id = results.test_id
JOIN runs ON runs.run_id = results.run_id
WHERE tests.must_handoff = 1
GROUP BY runs.run_id;

-- 5. What changed after the fixes?
-- Puts runs 1 and 2 side by side and keeps only the tests whose result changed.
SELECT tests.test_id, tests.question,
  CASE WHEN after_fixes.passed = 1 THEN 'improved' ELSE 'got worse' END AS change
FROM results AS before_fixes
JOIN results AS after_fixes ON after_fixes.test_id = before_fixes.test_id AND after_fixes.run_id = 2
JOIN tests ON tests.test_id = before_fixes.test_id
WHERE before_fixes.run_id = 1 AND before_fixes.passed <> after_fixes.passed;
