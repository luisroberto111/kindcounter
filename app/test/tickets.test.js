import test from 'node:test';
import assert from 'node:assert/strict';
import * as desk from '../tickets.js';
import { putArticle, loadQueries } from '../content.js';
import { runQueriesOn } from '../db.js';

const at = (s) => Date.parse(s + '-04:00');
const hours = (s, h) => desk.addWorkingHours(at(s), h);
const make = (db, topic = 'question') => desk.createTicket(db, { topic, source: 'form', messages: [{ kind: 'customer', body: 'Help' }] }, at('2026-12-29T10:00'));

test('deadlines count working hours only', () => {
  assert.equal(hours('2026-12-29T10:00', 4), at('2026-12-29T14:00')); // Tuesday
  assert.equal(hours('2026-12-29T16:00', 4), at('2026-12-30T11:00')); // over the night
  assert.equal(hours('2027-01-01T17:30', 1), at('2027-01-04T09:30')); // Friday to Monday
  assert.equal(hours('2027-01-02T12:00', 9), at('2027-01-04T18:00')); // Saturday, one full day
  assert.equal(hours('2026-12-29T06:00', 1), at('2026-12-29T10:00')); // before opening
});

test('topic decides team, priority and deadline', () => {
  const db = desk.openStore(':memory:');
  const t = desk.getTicket(db, make(db, 'security'));
  assert.deepEqual([t.team, t.priority, Date.parse(t.reply_due)], ['Security', 'urgent', at('2026-12-29T11:00')]);
  assert.throws(() => make(db, 'toString'), /topic/);
});

test('replies change the status and notes stay private', () => {
  const db = desk.openStore(':memory:'), id = make(db);
  desk.addReply(db, id, { as: 'note', body: 'secret' });
  assert.equal(desk.getTicket(db, id).first_reply_at, null);
  desk.addReply(db, id, { as: 'reply', body: 'Hello' });
  assert.equal(desk.getTicket(db, id).status, 'waiting');
  desk.updateTicket(db, id, { status: 'solved' });
  assert.ok(desk.getTicket(db, id).solved_at);
  desk.addReply(db, id, { as: 'customer', body: 'Still broken' });
  assert.deepEqual([desk.getTicket(db, id).status, desk.getTicket(db, id).solved_at], ['open', null]);
  const seen = JSON.stringify(desk.getTicket(db, id, true));
  assert.ok(!seen.includes('secret') && !seen.includes('Sent to'));
  assert.throws(() => desk.getTicket(db, 1001, true), /does not exist/); // another customer
  assert.throws(() => desk.updateTicket(db, id, { 'status = 1 --': 'x' }), /not allowed/);
});

test('escalation needs a new team and a reason', () => {
  const db = desk.openStore(':memory:'), id = make(db);
  assert.throws(() => desk.escalate(db, id, { team: 'General', reason: 'x' }), /already/);
  assert.throws(() => desk.escalate(db, id, { team: 'Technical', reason: ' ' }), /reason/);
  desk.escalate(db, id, { team: 'Technical', reason: 'Bug', urgent: true });
  const t = desk.getTicket(db, id);
  assert.deepEqual([t.team, t.assignee, t.priority, t.status, Date.parse(t.reply_due)], ['Technical', 'Priya Nair', 'urgent', 'open', at('2026-12-29T11:00')]);
  assert.match(t.messages.at(-1).body, /Reason: Bug/);
});

test('sample tickets and report agree, and reset restores them', () => {
  const db = desk.openStore(':memory:');
  let r = desk.report(db);
  assert.deepEqual([r.total, r.open + r.waiting + r.solved, r.chats.total], [10, 10, 0]);
  const [topics, teams, late, onTime] = runQueriesOn(db, loadQueries('support-queries.sql')).map((q) => { assert.equal(q.status, 'ok', q.error); return q.rows; });
  const sum = (rows, i) => rows.reduce((n, x) => n + x[i], 0);
  assert.deepEqual([sum(topics, 1), sum(teams, 1), sum(teams, 2), late.length, sum(onTime, 1), sum(onTime, 2)], [r.total, r.open, r.waiting, r.overdue, r.replied, r.onTime]);
  make(db);
  desk.resetStore(db);
  assert.equal(desk.report(db).total, 10);
});

test('articles are checked before saving', () => {
  const list = [{ slug: 'a', title: 'A', body: 'x', draft: false }];
  assert.equal(putArticle(list, { title: '¿Cómo pago?', body: 'Así', draft: true }).slug, 'como-pago');
  assert.throws(() => putArticle(list, { title: 'Como pago', body: 'x' }), /already exists/);
  assert.throws(() => putArticle(list, { slug: '../x', title: 'T', body: 'x' }), /does not exist/);
  assert.equal(putArticle(list, { slug: 'a', title: 'B', body: 'y' }).slug, 'a');
});
