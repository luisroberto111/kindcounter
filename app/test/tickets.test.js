import test from 'node:test';
import assert from 'node:assert/strict';
import * as desk from '../tickets.js';
import { putArticle, loadQueries } from '../content.js';
import { fillSampleData } from '../sample-data.js';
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
  assert.ok(seen.includes('BillHazel support'));
  assert.throws(() => desk.getTicket(db, 1400, true), /does not exist/); // another customer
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
  assert.deepEqual([r.total, r.open + r.waiting + r.solved, r.chats.total], [400, 400, 0]);
  const [topics, teams, late, onTime, , twice] = runQueriesOn(db, loadQueries('support-queries.sql')).map((q) => { assert.equal(q.status, 'ok', q.error); return q.rows; });
  const sum = (rows, i) => rows.reduce((n, x) => n + x[i], 0);
  assert.deepEqual([sum(topics, 1), sum(teams, 1), sum(teams, 2), late.length, sum(onTime, 1), sum(onTime, 2)], [r.total, r.open, r.waiting, r.overdue, r.replied, r.onTime]);
  assert.deepEqual(twice.map((x) => [x[1], Boolean(x[5])]).slice(0, 2), [['Grace Lindqvist', true], ['Ana Rojas', false]]);
  assert.equal(twice.length, 4);
  make(db);
  desk.resetStore(db);
  assert.equal(desk.report(db).total, 400);
});

test('sample data is realistic at any time of the week', () => {
  for (const s of ['2026-12-29T17:00', '2027-01-03T03:00', '2027-03-31T23:30']) {
    const now = at(s), db = desk.openStore(':memory:');
    db.exec('DELETE FROM ratings; DELETE FROM ticket_tags; DELETE FROM messages; DELETE FROM tickets; DELETE FROM payments; DELETE FROM customers');
    fillSampleData(db, { ...desk }, now);
    const n = (sql) => db.prepare(`SELECT COUNT(*) AS n FROM ${sql}`).get().n;
    assert.equal(n(`messages WHERE created_at > '${new Date(now).toISOString()}'`), 0);
    assert.equal(n('tickets WHERE first_reply_at < created_at OR solved_at < created_at'), 0);
    assert.equal(n("tickets WHERE status = 'solved' AND solved_at IS NULL"), 0);
    assert.equal(n("customers WHERE email NOT LIKE '%@example.com'"), 0);
    assert.equal(n('customers c JOIN payments p USING (customer_id) WHERE date(p.paid_on) < c.joined_on'), 0);
    db.close();
  }
});

test('search, tags, ratings and refunds follow the rules', () => {
  const db = desk.openStore(':memory:');
  assert.ok(desk.searchTickets(db, { view: 'all', q: 'suarez' }).rows.every((t) => t.customer === 'Camila Suárez'));
  assert.equal(desk.searchTickets(db, { view: 'all' }).rows.length, 40);
  assert.ok(desk.searchTickets(db, { view: 'solved', team: 'Billing', tag: 'refund' }).total > 0);
  assert.throws(() => desk.searchTickets(db, { view: 'constructor' }), /view/);
  assert.equal(desk.listCustomers(db, { plan: 'Free', q: 'elena' })[0].name, 'Elena Petrova');
  const id = make(db, 'billing'), ana = desk.getTicket(db, id).person, twice = ana.payments.find((p) => p.duplicate);
  desk.setTag(db, id, 'double charge', true);
  assert.deepEqual(desk.getTicket(db, id).tags, ['double charge']);
  assert.throws(() => desk.setTag(db, id, 'x', true), /list/);
  assert.throws(() => desk.refundDuplicate(db, ana.payments.find((p) => !p.duplicate).payment_id), /duplicate/);
  assert.throws(() => desk.refundDuplicate(db, twice.payment_id, 1001), /another customer/);
  desk.refundDuplicate(db, twice.payment_id, id);
  assert.match(desk.getTicket(db, id).messages.at(-1).body, /Refunded the duplicate payment of \$9/);
  assert.throws(() => desk.refundDuplicate(db, twice.payment_id, id), /duplicate/);
  assert.throws(() => desk.rateTicket(db, id, 5), /solved/);
  desk.updateTicket(db, id, { status: 'solved' });
  assert.throws(() => desk.rateTicket(db, id, 6), /1 to 5/);
  desk.rateTicket(db, id, 4);
  const seen = desk.getTicket(db, id, true);
  assert.deepEqual([seen.rating, 'person' in seen, 'tags' in seen], [4, false, false]);
});

test('articles are checked before saving', () => {
  const list = [{ slug: 'a', title: 'A', body: 'x', draft: false }];
  assert.equal(putArticle(list, { title: '¿Cómo pago?', body: 'Así', draft: true }).slug, 'como-pago');
  assert.throws(() => putArticle(list, { title: 'Como pago', body: 'x' }), /already exists/);
  assert.throws(() => putArticle(list, { slug: '../x', title: 'T', body: 'x' }), /does not exist/);
  assert.equal(putArticle(list, { slug: 'a', title: 'B', body: 'y' }).slug, 'a');
});
