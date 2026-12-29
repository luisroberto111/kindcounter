// The ticketing system: support rules, tickets, replies, escalations and reports.
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROOT } from './content.js';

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
CREATE TABLE tickets (
  ticket_id INTEGER PRIMARY KEY, subject TEXT NOT NULL, customer TEXT NOT NULL,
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

export function openStore(file = process.env.KC_SUPPORT_DB || path.join(ROOT, '6-sql', 'support.db')) {
  const db = new DatabaseSync(file);
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'tickets'").get()) { db.exec(SCHEMA); seed(db); }
  return db;
}
export function resetStore(db) {
  db.exec('DROP TABLE chats; DROP TABLE messages; DROP TABLE tickets;' + SCHEMA);
  seed(db);
}

const addMessage = (db, id, kind, author, body, at) => db.prepare('INSERT INTO messages (ticket_id, kind, author, body, created_at) VALUES (?,?,?,?,?)').run(id, kind, author, body, iso(at));
const row = (db, id) => { const t = db.prepare('SELECT * FROM tickets WHERE ticket_id = ?').get(Number(id) || 0); check(t, 'That ticket does not exist.'); return t; };

export function createTicket(db, { customer = CUSTOMER, topic, source, summary = null, messages, subject }, now = Date.now()) {
  check(Object.hasOwn(TOPICS, topic), 'Choose a topic.');
  check(messages?.length, 'Write a message first.');
  check(db.prepare('SELECT COUNT(*) n FROM tickets').get().n < 300, 'This demo is full. Reset the sample tickets first.');
  const { priority, team } = TOPICS[topic];
  const first = (subject || messages.find((m) => m.kind === 'customer').body).replace(/\s+/g, ' ');
  const id = Number(db.prepare('INSERT INTO tickets (ticket_id, subject, customer, topic, priority, team, source, summary, created_at, reply_due) VALUES ((SELECT COALESCE(MAX(ticket_id), 1000) + 1 FROM tickets),?,?,?,?,?,?,?,?,?)')
    .run(first.length > 80 ? first.slice(0, 77) + '...' : first, customer, topic, priority, team, source, summary, iso(now), dueFor(now, priority)).lastInsertRowid);
  for (const m of messages) addMessage(db, id, m.kind, m.kind === 'ai' ? 'AI agent' : customer, m.body, now);
  addMessage(db, id, 'event', 'KindCounter', `Sent to ${team} as ${priority} because the topic is "${TOPICS[topic].label}".`, now);
  return id;
}

export const listTickets = (db) => db.prepare(`SELECT *, (first_reply_at IS NULL AND status <> 'solved') AS needs_first_reply FROM tickets
  ORDER BY status = 'solved', status = 'waiting', first_reply_at IS NOT NULL, reply_due`).all();

// The customer never receives private notes, internal events or the summary.
export function getTicket(db, id, asCustomer = false) {
  const t = row(db, id);
  const messages = db.prepare('SELECT * FROM messages WHERE ticket_id = ? ORDER BY message_id').all(t.ticket_id);
  if (!asCustomer) return { ...t, messages };
  check(t.customer === CUSTOMER, 'That request does not exist.');
  const { ticket_id, subject, status, created_at, reply_due, first_reply_at } = t;
  return { ticket_id, subject, status, created_at, reply_due, first_reply_at, messages: messages.filter((m) => !['note', 'event'].includes(m.kind)) };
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
    topics: Object.entries(TOPICS).map(([k, v]) => ({ label: v.label, count: n((t) => t.topic === k) })).sort((a, b) => b.count - a.count),
    chats: db.prepare('SELECT COUNT(*) total, COUNT(ticket_id) tickets FROM chats').get(),
  };
}

// Invented tickets so the inbox isn't empty. None of them says it came from the AI, because it didn't answer them.
function seed(db, now = Date.now()) {
  const M = 60000;
  // [hours ago, customer, topic, subject, message, [[minutes later, kind, body], ...], final status]
  const list = [
    [0.4, 'Tomás Vidal', 'security', 'My bank account on the invoice is wrong', 'The bank details on my last two invoices are not mine and I never changed them. One client is about to pay today.', [], 'open'],
    [1.2, 'Grace Lindqvist', 'billing', 'Charged twice this month', 'I see two charges of $9 from BillHazel on the same day. Can you check?', [], 'open'],
    [2.5, 'Kofi Mensah', 'bug', 'Invoice bounced twice, address is correct', 'I checked the address with my client by phone. It has bounced two times now.', [[35, 'reply', 'Thanks for checking the address. Could you send me the invoice number so I can look at the bounce message?'], [70, 'customer', 'Sure, it is invoice 2043.']], 'open'],
    [5, 'Lucía Paredes', 'question', '¿Puedo poner dos impuestos en una factura?', 'Hola, necesito agregar dos impuestos distintos en la misma factura. No lo encontré en la ayuda.', [], 'open'],
    [26, 'Noah Becker', 'account', 'Our owner left the company', 'The account owner no longer works here. I need to become the owner to change our plan.', [[50, 'reply', 'I can help with that. First we need to confirm who you are. Can you write to us from the company email address on the account?']], 'waiting'],
    [30, 'Amara Okafor', 'bug', 'Reminders went out for a paid invoice', 'My client got a reminder yesterday, but I marked the invoice as paid last week.', [[90, 'note', 'Reproduced on a test account: the reminder was already queued when the invoice was marked as paid.'], [95, 'reply', 'You are right, and I am sorry about that. I could reproduce it and passed it to our technical team. I will write here when it is fixed.']], 'waiting'],
    [50, 'Jonas Weber', 'billing', 'Refund for last month', 'I forgot to cancel and did not use BillHazel last month. Can I get the money back?', [[120, 'reply', 'I checked your account. Because this is not your first paid month, our rule does not allow a refund. I cancelled the next payment as you asked, and you keep Solo until your billing month ends.'], [180, 'customer', 'Not what I hoped for, but thanks for the clear answer.']], 'solved'],
    [54, 'Camila Suárez', 'account', 'No me llega el correo de contraseña', 'Pedí el correo tres veces y ya revisé spam.', [[40, 'reply', 'Ya hiciste los pasos correctos. Tu proveedor estaba bloqueando nuestro correo. Lo desbloqueamos, ¿puedes pedirlo una vez más?'], [65, 'customer', '¡Ahora sí llegó! Gracias.']], 'solved'],
    [74, 'Ravi Menon', 'question', 'Can I change the reminder days?', 'I want reminders 5 days before the due date and not 3.', [[200, 'reply', 'The days are fixed for now: 3 days before, the due date and 7 days after. You can change the message. I have shared your request with the product team.']], 'solved'],
    [98, 'Elena Petrova', 'billing', 'Charged after cancelling', 'I cancelled on the 2nd and was charged on the 5th.', [[75, 'reply', 'I checked and the charge was our mistake. A teammate approved a full refund of $19 today.'], [130, 'customer', 'Thank you for the quick help.']], 'solved'],
  ];
  for (const [ago, customer, topic, subject, message, thread, status] of list.reverse()) {
    const at = now - ago * HOUR;
    const id = createTicket(db, { customer, topic, subject, source: 'form', messages: [{ kind: 'customer', body: message }] }, at);
    const person = TEAMS[TOPICS[topic].team], replies = thread.filter((m) => m[1] === 'reply');
    for (const [min, kind, body] of thread) addMessage(db, id, kind, kind === 'customer' ? customer : person, body, at + min * M);
    db.prepare('UPDATE tickets SET status = ?, assignee = ?, first_reply_at = ?, solved_at = ? WHERE ticket_id = ?')
      .run(status, thread.length ? person : null, replies.length ? iso(at + replies[0][0] * M) : null, status === 'solved' ? iso(at + thread.at(-1)[0] * M) : null, id);
  }
}
