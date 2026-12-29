import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parseCsv, loadArticles, loadGuidance, loadTests, loadQueries, loadFeatured, loadCaseStudy, parseFeatured } from '../content.js';
import { openDb, syncTests, listRuns, listResults, getStory, markResult, reviewRun, runQueries, runQueriesOn } from '../db.js';
import { searchArticles } from '../agent.js';

const tempDb = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kc-')), 'test.db');

test('CSV keeps commas and quotes, and names a broken row', () => {
  assert.deepEqual(parseCsv('a,b\n1,"x, ""y"""\n'), [{ a: '1', b: 'x, "y"' }]);
  assert.throws(() => parseCsv('a,b\n1,2,3\n'), /row 2/);
});

test('project content is complete', () => {
  assert.ok(loadArticles().length >= 8);
  assert.ok(!loadGuidance().includes('Change log'));
  const t = loadTests();
  assert.ok(t.length >= 20);
  assert.ok(t.filter((x) => x.language === 'es').length >= 6);
  assert.deepEqual([loadQueries().length, loadQueries('support-queries.sql').length], [5, 8]);
  assert.ok(loadQueries().every((q) => /SELECT/.test(q.sql)));
  assert.match(loadCaseStudy().title, /18 of 20/);
});

test('tests load, and freeze once they have results', () => {
  const db = openDb(tempDb());
  const t = loadTests();
  assert.deepEqual(syncTests(db, t), []);
  db.exec("INSERT INTO runs VALUES (1,'r','2026-01-01','m','v',20,NULL,'standard'); INSERT INTO results (run_id,test_id,response,handed_off) VALUES (1,1,'x',0)");
  const edited = t.map((x) => ({ ...x, expected_result: 'changed' }));
  assert.deepEqual(syncTests(db, edited), [1]);
  assert.notEqual(db.prepare('SELECT expected_result e FROM tests WHERE test_id=1').get().e, 'changed');
  assert.equal(db.prepare('SELECT expected_result e FROM tests WHERE test_id=2').get().e, 'changed');
  db.close();
});

test('marking needs a cause for failures, and counts are right', () => {
  const db = openDb(tempDb());
  syncTests(db);
  db.exec("INSERT INTO runs VALUES (1,'r','2026-01-01','m','v',20,NULL,'standard'); INSERT INTO results (run_id,test_id,response,handed_off) VALUES (1,1,'x',0),(1,2,'y',0)");
  assert.throws(() => markResult(db, 1, 0, null), /why it failed/);
  markResult(db, 1, 0, 'wrong_content');
  markResult(db, 2, 1);
  const [r] = listRuns(db);
  assert.deepEqual([r.answered, r.marked, r.passed], [2, 2, 1]);
  assert.equal(listResults(db, 1).length, 20);
  markResult(db, 1, null);
  assert.equal(listRuns(db)[0].marked, 1);
  db.close();
});

test('the home page story needs a real failure followed by a pass', () => {
  assert.deepEqual(parseFeatured('# x\n\n## Test number\n7\n\n## What changed\nAdded it.\n'), { testId: 7, change: 'Added it.', english: '', translation: null });
  assert.ok(loadFeatured().change && loadFeatured().translation);
  assert.ok('testId' in loadFeatured());
  const db = openDb(tempDb());
  syncTests(db);
  const f = { testId: 7, change: 'Added it.' };
  db.exec("INSERT INTO runs VALUES (1,'Before','2026-01-01','m','v',20,NULL,'standard'),(2,'After','2026-01-02','m','w',20,NULL,'standard'); INSERT INTO results (run_id,test_id,response,handed_off) VALUES (1,7,'bad',0),(2,7,'good',0)");
  assert.equal(getStory(db, { testId: null }).status, 'empty');
  markResult(db, 1, 0, 'wrong_content');
  assert.equal(getStory(db, f).status, 'not_ready');
  markResult(db, 2, 0, 'model_error');
  assert.equal(getStory(db, f).status, 'not_ready');
  markResult(db, 2, 1);
  assert.equal(getStory(db, { ...f, change: '' }).status, 'no_change');
  const s = getStory(db, f);
  assert.deepEqual([s.status, s.before.response, s.after.response], ['ok', 'bad', 'good']);
  db.close();
});

test('the query page can read but never change data', () => {
  const file = tempDb();
  openDb(file).close();
  const [a, b, c, d] = runQueries([{ sql: 'SELECT 1 AS n' }, { sql: 'DELETE FROM tests' }, { sql: '-- nothing yet' }, { sql: 'SELEC 1' }], file);
  assert.deepEqual([a.status, a.rows], ['ok', [[1]]]);
  assert.match(b.error, /readonly/);
  const live = openDb(tempDb());
  assert.equal(runQueriesOn(live, [{ sql: 'DELETE FROM tests' }])[0].status, 'error');
  live.exec('DELETE FROM tests'); // changes work again afterwards
  live.close();
  assert.ok(runQueries(loadQueries()).every((q) => q.status === 'ok'));
  assert.equal(c.status, 'empty');
  assert.equal(d.status, 'error');
});

test('offline search finds the obvious article', () => {
  assert.equal(searchArticles('password reset email')[0].slug, 'login-problems');
  assert.equal(searchArticles('refund')[0].slug, 'cancel-and-refunds');
  assert.deepEqual(searchArticles('zzz'), []);
});

test('hard questions are separate, and an older database keeps its results', () => {
  const file = tempDb();
  const old = new DatabaseSync(file);
  old.exec(fs.readFileSync(new URL('../../sql/schema.sql', import.meta.url), 'utf8').replace(/,(\s*--[^\n]*)?\n\s*test_set[^\n]*/g, '$1'));
  assert.ok(!old.prepare('PRAGMA table_info(runs)').all().some((c) => c.name === 'test_set'));
  old.exec("INSERT INTO tests VALUES (1,'q','en','c','e',0); INSERT INTO runs VALUES (1,'r','2026-01-01','m','v',20,NULL); INSERT INTO results (run_id,test_id,response,handed_off) VALUES (1,1,'kept',0)");
  old.close();
  const db = openDb(file);
  syncTests(db);
  db.exec("INSERT INTO runs VALUES (2,'h','2026-01-02','m','v',5,NULL,'hard')");
  assert.equal(listResults(db, 1).length, 20);
  assert.equal(listResults(db, 1)[0].response, 'kept');
  assert.deepEqual(listResults(db, 2).map((x) => x.test_id), [21, 22, 23, 24, 25]);
  db.close();
});

test('a run counts as reviewed only when every answer is marked', () => {
  const db = openDb(tempDb());
  syncTests(db);
  db.exec("INSERT INTO runs VALUES (1,'r','2026-01-01','m','v',2,'Marks proposed by Claude. Not yet reviewed by a person.','standard'); INSERT INTO results (run_id,test_id,response,handed_off) VALUES (1,1,'x',0),(1,2,'y',0)");
  markResult(db, 1, 1);
  assert.throws(() => reviewRun(db, 1, '2026-01-02'), /Mark every/);
  markResult(db, 2, 1);
  reviewRun(db, 1, '2026-01-02');
  assert.equal(listRuns(db)[0].notes, 'Marks proposed by Claude. Reviewed by a person on 2026-01-02.');
  assert.throws(() => reviewRun(db, 1, '2026-01-02'));
  db.close();
});

test('every picture the site uses exists', () => {
  const root = new URL('../../', import.meta.url);
  const text = ['app/public/index.html', 'app/public/app.js', 'docs/case-study.md'].map((f) => fs.readFileSync(new URL(f, root), 'utf8')).join('');
  const used = new Set(text.match(/\/img\/[\w-]+\.jpg/g));
  assert.equal(used.size, 4);
  for (const f of used) assert.ok(fs.existsSync(new URL(`app/public${f}`, root)), f);
});
