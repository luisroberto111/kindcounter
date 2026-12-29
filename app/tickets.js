// The ticketing system: support rules, tickets, replies, escalations and reports.
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT } from './content.js';
import { fillSampleData, TAGS } from './sample-data.js';
export { TAGS };

// Topic -> priority and team. Keep this in step with section 4 of the company file.
export const TOPICS = {
  security: { label: 'Security', priority: 'urgent', team: 'Security' },
  billing: { label: 'Charges and refunds', priority: 'normal', team: 'Billing' },
  bug: { label: 'Something doesn\'t work', priority: 'normal', team: 'Technical' },
  account: { label: 'Account owner or data', priority: 'normal', team: 'Security' },
  question: { label: 'Question', priority: 'low', team: 'General' },
};
export const REPLY_HOURS = { urgent: 1, normal: 4, low: 9 }; // working hours to the first reply
export const TEAMS = { General: 'Lena Ortiz', Billing: 'Diego Salas', Technical: 'Priya Nair', Security: 'Marta Ruiz' };
export const AGENTS = ['You', ...Object.values(TEAMS)];
export const STATUSES = ['open', 'waiting', 'solved'];
export const CUSTOMER = 'Ana Rojas'; // the role a visitor plays
export const SAVED_REPLIES = [
  { title: 'Ask for details', body: 'Thanks for writing. So I can check this, could you tell me the invoice number and what you see on the screen?' },
  { title: 'Refund: being checked', body: 'Thanks for telling us. I\'m checking the charge on your account now. If it was a mistake, our rule is a full refund. I\'ll reply here with the result.' },
  { title: 'Reset email: checking for a block', body: 'You\'ve already done the right steps, so I won\'t ask you to repeat them. I\'m checking whether our email to you is being blocked and will reply here.' },
  { title: 'Security: first steps', body: 'We\'re treating this as urgent. Please change your BillHazel password now, and ask your clients not to pay recent invoices until we confirm the bank details with you.' },
];

const SCHEMA = `
CREATE TABLE customers (
  customer_id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, business TEXT NOT NULL, email TEXT NOT NULL,
  country TEXT NOT NULL, plan TEXT NOT NULL CHECK (plan IN ('Free','Solo','Studio')), joined_on TEXT NOT NULL
);
CREATE TABLE payments (
  payment_id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(customer_id),
  paid_on TEXT NOT NULL, amount REAL NOT NULL, status TEXT NOT NULL CHECK (status IN ('paid','failed','refunded'))
);
CREATE TABLE tickets (
  ticket_id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(customer_id), subject TEXT NOT NULL, customer TEXT NOT NULL,
  topic TEXT NOT NULL, priority TEXT NOT NULL, team TEXT NOT NULL, assignee TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','waiting','solved')),
  source TEXT NOT NULL CHECK (source IN ('ai','form')), summary TEXT,
  created_at TEXT NOT NULL, reply_due TEXT NOT NULL, first_reply_at TEXT, escalated_at TEXT, solved_at TEXT
);
CREATE TABLE messages (
  message_id INTEGER PRIMARY KEY, ticket_id INTEGER NOT NULL REFERENCES tickets(ticket_id),
  kind TEXT NOT NULL CHECK (kind IN ('customer','ai','reply','note','event')),
  author TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE ticket_tags (ticket_id INTEGER NOT NULL REFERENCES tickets(ticket_id), tag TEXT NOT NULL, PRIMARY KEY (ticket_id, tag));
CREATE TABLE ratings (ticket_id INTEGER PRIMARY KEY REFERENCES tickets(ticket_id), score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5), rated_at TEXT NOT NULL);
CREATE INDEX messages_ticket ON messages (ticket_id);
CREATE TABLE chats (chat_id TEXT PRIMARY KEY, started_at TEXT NOT NULL, ticket_id INTEGER REFERENCES tickets(ticket_id));`;

const HOUR = 3_600_000;
// Working hours are Monday to Friday, 9:00 to 18:00 (UTC-4).
export function addWorkingHours(ms, hours) {
  let left = hours * HOUR, t = ms - 4 * HOUR; // from here, UTC fields read as local time
  for (;;) {
    const d = new Date(t), day = d.getUTCDay(), at = (h) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h);
    if (day === 0 || day === 6 || t >= at(18)) { t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 9); continue; }
    if (t < at(9)) t = at(9);
    if (t + left <= at(18)) return t + left + 4 * HOUR;
    left -= at(18) - t;
    t = at(18);
  }
}
const iso = (ms) => new Date(ms).toISOString();
const dueFor = (created, priority) => iso(addWorkingHours(created, REPLY_HOURS[priority]));
const check = (ok, message) => { if (!ok) throw new RangeError(message); };
const text = (s, max, what) => { check(typeof s === 'string' && s.trim(), `Write ${what} first.`); check(s.length <= max, `Keep it under ${max} characters.`); return s.trim(); };

const TABLES = ['chats', 'ratings', 'ticket_tags', 'messages', 'tickets', 'payments', 'customers'];
export function openStore(file = process.env.KC_SUPPORT_DB || path.join(ROOT, 'sql', 'support.db')) {
  const db = new DatabaseSync(file);
  // This file only holds sample data, so an older design is replaced.
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'customers'").get()) resetStore(db);
  return db;
}
export function resetStore(db) {
  db.exec(TABLES.map((t) => `DROP TABLE IF EXISTS ${t};`).join('') + SCHEMA);
  fillSampleData(db, { TOPICS, TEAMS, REPLY_HOURS, addWorkingHours });
}

const addMessage = (db, id, kind, author, body, at) => db.prepare('INSERT INTO messages (ticket_id, kind, author, body, created_at) VALUES (?,?,?,?,?)').run(id, kind, author, body, iso(at));
const row = (db, id) => { const t = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(Number(id) || 0); check(t, 'That ticket does not exist.'); return t; };

export function createTicket(db, { customer = CUSTOMER, topic, source, summary = null, messages, subject }, now = Date.now()) {
  check(Object.hasOwn(TOPICS, topic), 'Choose a topic.');
  check(messages?.length, 'Write a message first.');
  check(db.prepare('SELECT COUNT(*) n FROM tickets').get().n < 700, 'This demo is full. Reset the sample tickets first.');
  const { priority, team } = TOPICS[topic];
  const first = (subject || messages.find((m) => m.kind === 'customer').body).replace(/\s+/g, ' ');
  const { customer_id } = db.prepare('SELECT customer_id FROM customers WHERE name = ?').get(customer);
  const id = Number(db.prepare('INSERT INTO tickets (ticket_id, customer_id, subject, customer, topic, priority, team, source, summary, created_at, reply_due) VALUES ((SELECT COALESCE(MAX(ticket_id), 1000) + 1 FROM tickets),?,?,?,?,?,?,?,?,?,?)')
    .run(customer_id, first.length > 80 ? first.slice(0, 77) + '...' : first, customer, topic, priority, team, source, summary, iso(now), dueFor(now, priority)).lastInsertRowid);
  for (const m of messages) addMessage(db, id, m.kind, m.kind === 'ai' ? 'AI agent' : customer, m.body, now);
  addMessage(db, id, 'event', 'KindCounter', `Sent to ${team} as ${priority} because the topic is "${TOPICS[topic].label}".`, now);
  return id;
}

export const listTickets = (db) => db.prepare(`SELECT *, (first_reply_at IS NULL AND status <> 'solved') AS needs_first_reply FROM tickets
  ORDER BY status = 'solved', status = 'waiting', first_reply_at IS NOT NULL,
    CASE WHEN status = 'solved' THEN -julianday(created_at) ELSE julianday(reply_due) END`).all();

// Search ignores capitals and accents: "suarez" finds "Suárez".
const flat = (x) => String(x).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const matches = (q, ...fields) => { const all = flat(fields.join(' ')); return flat(q || '').split(/\s+/).every((w) => all.includes(w.replace(/^#/, ''))); };
const VIEWS = { open: (t) => t.status === 'open', waiting: (t) => t.status === 'waiting', solved: (t) => t.status === 'solved', escalated: (t) => t.escalated_at, all: () => true };
export function searchTickets(db, { view = 'open', q, team, priority, topic, tag, limit } = {}) {
  check(Object.hasOwn(VIEWS, view), 'That view does not exist.');
  const tags = Map.groupBy(db.prepare('SELECT ticket_id, tag FROM ticket_tags').all(), (x) => x.ticket_id);
  const found = listTickets(db).map((t) => ({ ...t, tags: (tags.get(t.ticket_id) || []).map((x) => x.tag) }))
    .filter((t) => (!team || t.team === team) && (!priority || t.priority === priority) && (!topic || t.topic === topic) && (!tag || t.tags.includes(tag)) && matches(q, t.ticket_id, t.subject, t.customer, t.tags.join(' ')));
  const rows = found.filter(VIEWS[view]);
  return { counts: Object.fromEntries(Object.entries(VIEWS).map(([k, f]) => [k, found.filter(f).length])), total: rows.length,
    rows: rows.slice(0, Math.min(Number(limit) || 40, 700)).map(({ ticket_id, subject, customer, team: tm, priority: p, status, first_reply_at, reply_due }) => ({ ticket_id, subject, customer, team: tm, priority: p, status, first_reply_at, reply_due })) };
}

// A payment is a duplicate when the same customer already paid the same amount on the same day.
const DUPLICATE = `p.status = 'paid' AND EXISTS (SELECT 1 FROM payments o WHERE o.customer_id = p.customer_id AND o.payment_id < p.payment_id
  AND o.status = 'paid' AND o.amount = p.amount AND date(o.paid_on) = date(p.paid_on))`;
export function getCustomer(db, id) {
  const c = db.prepare('SELECT * FROM customers WHERE customer_id = ?').get(Number(id) || 0);
  check(c, 'That customer does not exist.');
  return { ...c, payments: db.prepare(`SELECT p.*, (${DUPLICATE}) AS duplicate FROM payments p WHERE customer_id = ? ORDER BY paid_on DESC, payment_id DESC`).all(c.customer_id),
    tickets: db.prepare('SELECT t.ticket_id, t.subject, t.status, t.team, t.created_at, r.score FROM tickets t LEFT JOIN ratings r USING (ticket_id) WHERE t.customer_id = ? ORDER BY t.created_at DESC').all(c.customer_id) };
}
export function listCustomers(db, { q, plan } = {}) {
  const rows = db.prepare(`SELECT c.*, COUNT(t.ticket_id) AS tickets, SUM(t.status = 'open') AS open, MAX(t.created_at) AS last_ticket, ROUND(AVG(r.score), 1) AS rating
    FROM customers c LEFT JOIN tickets t USING (customer_id) LEFT JOIN ratings r USING (ticket_id) GROUP BY c.customer_id ORDER BY last_ticket DESC`).all();
  return rows.filter((c) => (!plan || c.plan === plan) && matches(q, c.name, c.business, c.email, c.country));
}
// BillHazel's rule: a charge made by mistake is always refunded in full. Other refunds aren't offered here.
export function refundDuplicate(db, id, ticketId, now = Date.now()) {
  const p = db.prepare(`SELECT p.* FROM payments p WHERE p.payment_id = ? AND ${DUPLICATE}`).get(Number(id) || 0);
  check(p, 'Only a duplicate payment can be refunded here.');
  const t = ticketId ? row(db, ticketId) : null;
  check(!t || t.customer_id === p.customer_id, 'That ticket belongs to another customer.');
  db.prepare("UPDATE payments SET status = 'refunded' WHERE payment_id = ?").run(p.payment_id);
  if (t) addMessage(db, t.ticket_id, 'event', 'You', `Refunded the duplicate payment of $${p.amount} from ${p.paid_on.slice(0, 10)}.`, now);
}
export function setTag(db, id, tag, on) {
  const t = row(db, id);
  check(TAGS.includes(tag), 'Choose a tag from the list.');
  db.prepare(on ? 'INSERT OR IGNORE INTO ticket_tags (ticket_id, tag) VALUES (?,?)' : 'DELETE FROM ticket_tags WHERE ticket_id = ? AND tag = ?').run(t.ticket_id, tag);
}
export function rateTicket(db, id, score, now = Date.now()) {
  const t = row(db, id);
  check(t.customer === CUSTOMER, 'That request does not exist.');
  check(t.status === 'solved', 'You can rate a request after it is solved.');
  check(Number.isInteger(score) && score >= 1 && score <= 5, 'Choose a score from 1 to 5.');
  db.prepare('INSERT OR REPLACE INTO ratings (ticket_id, score, rated_at) VALUES (?,?,?)').run(t.ticket_id, score, iso(now));
}

// The customer never receives private notes, internal events or the summary.
export function getTicket(db, id, asCustomer = false) {
  const t = row(db, id);
  const messages = db.prepare('SELECT * FROM messages WHERE ticket_id = ? ORDER BY message_id').all(t.ticket_id);
  const rating = db.prepare('SELECT score FROM ratings WHERE ticket_id = ?').get(t.ticket_id)?.score ?? null;
  if (!asCustomer) return { ...t, rating, messages, tags: db.prepare('SELECT tag FROM ticket_tags WHERE ticket_id = ? ORDER BY tag').all(t.ticket_id).map((x) => x.tag), person: getCustomer(db, t.customer_id) };
  check(t.customer === CUSTOMER, 'That request does not exist.');
  const { ticket_id, subject, status, created_at, reply_due, first_reply_at } = t;
  return { ticket_id, subject, status, created_at, reply_due, first_reply_at, rating, messages: messages.filter((m) => !['note', 'event'].includes(m.kind)).map((m) => (m.kind === 'reply' ? { ...m, author: 'BillHazel support' } : m)) };
}

export function addReply(db, id, { as, body }, now = Date.now()) {
  const t = row(db, id);
  check(['customer', 'reply', 'note'].includes(as), 'Choose a reply or a note.');
  if (as === 'customer') check(t.customer === CUSTOMER, 'That request does not exist.');
  check(db.prepare('SELECT COUNT(*) n FROM messages WHERE ticket_id = ?').get(t.ticket_id).n < 100, 'This ticket is full.');
  addMessage(db, t.ticket_id, as, as === 'customer' ? t.customer : 'You', text(body, 1500, 'a message'), now);
  if (as === 'reply') db.prepare("UPDATE tickets SET status = 'waiting', solved_at = NULL, first_reply_at = COALESCE(first_reply_at, ?), assignee = COALESCE(assignee, 'You') WHERE ticket_id = ?").run(iso(now), t.ticket_id);
  if (as === 'customer') db.prepare("UPDATE tickets SET status = 'open', solved_at = NULL WHERE ticket_id = ?").run(t.ticket_id);
}

export function updateTicket(db, id, changes, now = Date.now()) {
  const t = row(db, id);
  const allowed = { status: STATUSES, priority: Object.keys(REPLY_HOURS), assignee: [...AGENTS, null] };
  for (const [field, value] of Object.entries(changes)) {
    check(Object.hasOwn(allowed, field) && allowed[field].includes(value), 'That change is not allowed.');
    if (t[field] === value) continue;
    db.prepare(`UPDATE tickets SET ${field} = ? WHERE ticket_id = ?`).run(value, t.ticket_id);
    if (field === 'priority') db.prepare('UPDATE tickets SET reply_due = ? WHERE ticket_id = ?').run(dueFor(Date.parse(t.created_at), value), t.ticket_id);
    if (field === 'status') db.prepare('UPDATE tickets SET solved_at = ? WHERE ticket_id = ?').run(value === 'solved' ? iso(now) : null, t.ticket_id);
    addMessage(db, t.ticket_id, 'event', 'You', `Changed ${field} from ${t[field] ?? 'nobody'} to ${value ?? 'nobody'}.`, now);
  }
}

export function escalate(db, id, { team, reason, urgent }, now = Date.now()) {
  const t = row(db, id);
  check(Object.hasOwn(TEAMS, team), 'Choose a team.');
  check(team !== t.team, `This ticket is already with ${t.team}.`);
  const why = text(reason, 500, 'the reason');
  if (urgent) updateTicket(db, id, { priority: 'urgent' }, now);
  db.prepare("UPDATE tickets SET team = ?, assignee = ?, escalated_at = ?, status = 'open', solved_at = NULL WHERE ticket_id = ?").run(team, TEAMS[team], iso(now), t.ticket_id);
  addMessage(db, t.ticket_id, 'event', 'You', `Escalated from ${t.team} to ${team} (${TEAMS[team]}). Reason: ${why}`, now);
}

export function startChat(db, id, now = Date.now()) { db.prepare('INSERT OR IGNORE INTO chats (chat_id, started_at) VALUES (?,?)').run(id, iso(now)); }
export function linkChat(db, id, ticketId) { db.prepare('UPDATE chats SET ticket_id = ? WHERE chat_id = ?').run(ticketId, id); }

export function report(db, now = Date.now()) {
  const all = listTickets(db), n = (f) => all.filter(f).length;
  const waits = all.filter((t) => t.first_reply_at).map((t) => (Date.parse(t.first_reply_at) - Date.parse(t.created_at)) / 60000).sort((a, b) => a - b);
  const mid = waits.length >> 1;
  return {
    total: all.length, open: n((t) => t.status === 'open'), waiting: n((t) => t.status === 'waiting'), solved: n((t) => t.status === 'solved'),
    overdue: n((t) => t.needs_first_reply && Date.parse(t.reply_due) < now),
    escalated: n((t) => t.escalated_at), replied: waits.length,
    onTime: n((t) => t.first_reply_at && t.first_reply_at <= t.reply_due),
    medianMinutes: waits.length ? Math.round(waits.length % 2 ? waits[mid] : (waits[mid - 1] + waits[mid]) / 2) : null,
    ratings: db.prepare('SELECT COUNT(*) AS count, ROUND(AVG(score), 1) AS average FROM ratings').get(),
    chats: db.prepare('SELECT COUNT(*) total, COUNT(ticket_id) tickets FROM chats').get(),
  };
}
