-- Fictional company. Sample data.
-- Each question is answered from the saved test results.

-- 1. How many tests passed in each run?
-- A pass is saved as 1 and a fail as 0, so adding them up counts the passes.
SELECT run_id, SUM(passed) AS tests_passed
FROM results
GROUP BY run_id;

-- 2. What percentage passed in each run?
-- The average of the 1s and 0s, times 100, is the percentage.
SELECT runs.run_name, ROUND(100.0 * AVG(results.passed), 1) AS percent_passed
FROM results
JOIN runs ON runs.run_id = results.run_id
GROUP BY runs.run_id;

-- 3. How many failures did each cause produce?
-- Keeps only the failed tests, then counts them by cause.
SELECT failure_cause, COUNT(*) AS failures
FROM results
WHERE passed = 0
GROUP BY failure_cause;

-- 4. Is the pass rate different in English and Spanish?
-- Compares the languages in the two runs of the same 20 tests.
SELECT runs.run_name, tests.language, COUNT(*) AS tests, SUM(results.passed) AS tests_passed
FROM results
JOIN tests ON tests.test_id = results.test_id
JOIN runs ON runs.run_id = results.run_id
WHERE runs.test_set = 'standard'
GROUP BY runs.run_id, tests.language;

-- 5. Which tests should have been handed off but were not?
-- An empty answer is good: no customer who needed a person was missed.
SELECT results.run_id, tests.test_id, tests.question
FROM results
JOIN tests ON tests.test_id = results.test_id
WHERE tests.must_handoff = 1 AND results.handed_off = 0;

-- 6. Which tests failed in run 1 and passed in run 2? Did any get worse?
-- Puts both runs side by side and keeps only the tests whose result changed.
SELECT tests.test_id, tests.question,
  CASE WHEN after_fixes.passed = 1 THEN 'improved' ELSE 'got worse' END AS change
FROM results AS before_fixes
JOIN results AS after_fixes ON after_fixes.test_id = before_fixes.test_id AND after_fixes.run_id = 2
JOIN tests ON tests.test_id = before_fixes.test_id
WHERE before_fixes.run_id = 1 AND before_fixes.passed <> after_fixes.passed;
