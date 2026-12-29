import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT, loadTests } from './content.js';

export const CAUSES = ['missing_content', 'wrong_content', 'bad_instruction', 'model_error'];
export const SETS = ['standard', 'hard'];
export const DB_PATH = process.env.KC_DB || path.join(ROOT, 'sql', 'project.db');

export function openDb(file = DB_PATH) {
  const isNew = !fs.existsSync(file);
  const db = new DatabaseSync(file);
  if (isNew) db.exec(fs.readFileSync(path.join(ROOT, 'sql', 'schema.sql'), 'utf8'));
  // Databases made before the hard questions existed get the new column. Their tests and runs are all standard.
  for (const t of ['tests', 'runs'])
    if (!db.prepare(`PRAGMA table_info(${t})`).all().some((c) => c.name === 'test_set'))
      db.exec(`ALTER TABLE ${t} ADD COLUMN test_set TEXT NOT NULL DEFAULT 'standard' CHECK (test_set IN ('standard','hard'))`);
  return db;
}

// Copies the CSV into the database. A test that already has results is frozen:
// changing the question or the expected answer afterwards would make runs impossible to compare.
export function syncTests(db, tests = loadTests()) {
  const frozen = [];
  const cols = ['question', 'language', 'category', 'expected_result', 'must_handoff', 'test_set'];
  db.exec('BEGIN');
  try {
    const ids = new Set();
    for (const t of tests) {
      const id = Number(t.test_id), v = { ...t, must_handoff: Number(t.must_handoff) };
      if (!Number.isInteger(id) || ids.has(id)) throw new Error(`test-questions.csv: test_id "${t.test_id}" is missing or repeated.`);
      ids.add(id);
      const old = db.prepare('SELECT * FROM tests WHERE test_id = ?').get(id);
      const used = db.prepare('SELECT 1 FROM results WHERE test_id = ?').get(id);
      if (!old) db.prepare('INSERT INTO tests (test_id, question, language, category, expected_result, must_handoff, test_set) VALUES (?,?,?,?,?,?,?)').run(id, ...cols.map((c) => v[c]));
      else if (cols.some((c) => old[c] !== v[c])) {
        if (used) frozen.push(id);
        else db.prepare('UPDATE tests SET question=?, language=?, category=?, expected_result=?, must_handoff=?, test_set=? WHERE test_id=?').run(...cols.map((c) => v[c]), id);
      }
    }
    for (const { test_id } of db.prepare('SELECT test_id FROM tests WHERE test_id NOT IN (SELECT test_id FROM results)').all())
      if (!ids.has(test_id)) db.prepare('DELETE FROM tests WHERE test_id = ?').run(test_id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return frozen;
}

export const listRuns = (db) => db.prepare(`
  SELECT r.*, COUNT(x.result_id) AS answered, COUNT(x.passed) AS marked, COALESCE(SUM(x.passed), 0) AS passed
  FROM runs r LEFT JOIN results x ON x.run_id = r.run_id
  GROUP BY r.run_id ORDER BY r.run_id`).all();

export const listResults = (db, runId) => db.prepare(`
  SELECT t.*, x.result_id, x.response, x.handed_off, x.passed, x.failure_cause
  FROM tests t LEFT JOIN results x ON x.test_id = t.test_id AND x.run_id = ?1
  WHERE t.test_set = COALESCE((SELECT test_set FROM runs WHERE run_id = ?1), 'standard')
  ORDER BY t.test_id`).all(runId);

// The home page story. It exists only if the test failed in one run and its latest marked answer passed.
export function getStory(db, { testId, change, english, translation }) {
  if (!testId) return { status: 'empty' };
  const rows = db.prepare(`
    SELECT t.question, t.language, t.expected_result, x.response, x.handed_off, x.passed, x.failure_cause, r.run_name
    FROM results x JOIN runs r ON r.run_id = x.run_id JOIN tests t ON t.test_id = x.test_id
    WHERE x.test_id = ? AND x.passed IS NOT NULL ORDER BY x.run_id`).all(testId);
  const after = rows.at(-1), before = rows.findLast((r) => r.passed === 0);
  if (!before || !after.passed) return { status: 'not_ready', testId };
  if (!change) return { status: 'no_change', testId };
  return { status: 'ok', testId, change, english, translation, before, after };
}

export function markResult(db, id, passed, cause) {
  if (![0, 1, null].includes(passed)) throw new Error('Choose pass or fail.');
  if (passed === 0 && !CAUSES.includes(cause)) throw new Error('Choose why it failed.');
  const r = db.prepare('UPDATE results SET passed = ?, failure_cause = ? WHERE result_id = ?').run(passed, passed === 0 ? cause : null, id);
  if (!r.changes) throw new Error('That result does not exist.');
}

const UNREVIEWED = 'Not yet reviewed by a person.';
// Records that a person checked every mark in a run.
export function reviewRun(db, id, date) {
  const r = listRuns(db).find((x) => x.run_id === id);
  if (!r?.notes?.includes(UNREVIEWED) || r.marked < r.test_count) throw new Error('Mark every answer first.');
  db.prepare('UPDATE runs SET notes = ? WHERE run_id = ?').run(r.notes.replace(UNREVIEWED, `Reviewed by a person on ${date}.`), id);
}

// Runs the queries behind the reports. While they run, the database refuses any change.
export function runQueriesOn(db, queries) {
  db.exec('PRAGMA query_only = ON');
  try {
    return queries.map((q) => {
      if (!q.sql.replace(/--.*$/gm, '').trim()) return { ...q, status: 'empty' };
      try {
        const rows = db.prepare(q.sql).all();
        return { ...q, status: 'ok', columns: rows.length ? Object.keys(rows[0]) : [], rows: rows.slice(0, 100).map((r) => Object.values(r)) };
      } catch (e) { return { ...q, status: 'error', error: e.message }; }
    });
  } finally { db.exec('PRAGMA query_only = OFF'); }
}
export function runQueries(queries, file = DB_PATH) {
  const db = new DatabaseSync(file, { readOnly: true });
  try { return runQueriesOn(db, queries); } finally { db.close(); }
}
