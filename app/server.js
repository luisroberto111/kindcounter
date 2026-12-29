import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { loadArticles, putArticle, writeArticle, loadFeatured, loadQueries, loadCaseStudy, contentVersion } from './content.js';
import { openDb, syncTests, listRuns, listResults, getStory, markResult, reviewRun, runQueries, runQueriesOn, CAUSES, SETS } from './db.js';
import { askAgent, explainError, failedCost, hasKey, searchArticles, MODEL } from './agent.js';
import * as desk from './tickets.js';
import { createLimiter, createConversations, PUBLIC_MAX_TOKENS, RESERVE } from './limits.js';

const PORT = Number(process.env.PORT) || 4173;
// Public mode is what visitors see: live chat with limits, and no way to run or mark tests.
// On the internet, set KC_PUBLIC_HOST to the site's address. "npm run visitor" previews it on this computer.
const PUBLIC_HOST = process.env.KC_PUBLIC_HOST || process.env.RENDER_EXTERNAL_HOSTNAME; // Render sets the second one by itself
const PUBLIC_MODE = Boolean(PUBLIC_HOST) || process.argv.includes('--public');
const MAX_CHARS = PUBLIC_MODE ? 500 : 2000;
const limiter = createLimiter({ dailyUsd: Number(process.env.KC_DAILY_USD) || 1 });
const conversations = createConversations();

const PUBLIC = path.join(import.meta.dirname, 'public');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const db = openDb();
const localDesk = PUBLIC_MODE ? null : desk.openStore();
let active = null; // the run being sent right now

class BadRequest extends Error {}
const need = (ok, message) => { if (!ok) throw new BadRequest(message); };

async function body(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; need(raw.length < 50_000, 'That message is too long.'); }
  let data;
  try { data = JSON.parse(raw || '{}'); } catch { throw new BadRequest('The request was not valid JSON.'); }
  need(data && typeof data === 'object', 'The request was not valid JSON.');
  return data;
}

// Visitors each get a private copy of the tickets and articles, kept in memory for two hours.
const sandboxes = new Map();
function sessionOf(req, res) {
  if (!PUBLIC_MODE) return { db: localDesk, all: () => loadArticles(true), save: (a) => { const x = putArticle(loadArticles(true), a); writeArticle(x); return x; } };
  const id = req.headers.cookie?.match(/(?:^|; )kc=([\w-]{36})/)?.[1], now = Date.now();
  for (const [k, s] of sandboxes) if (now - s.at > 7_200_000) { s.db.close(); sandboxes.delete(k); }
  let s = sandboxes.get(id);
  if (!s) {
    if (sandboxes.size >= 150) { const [k, old] = sandboxes.entries().next().value; old.db.close(); sandboxes.delete(k); }
    const key = crypto.randomUUID(), articles = loadArticles(true);
    s = { db: desk.openStore(':memory:'), articles, all: () => s.articles, save: (a) => putArticle(s.articles, a) };
    sandboxes.set(key, s);
    res.setHeader('Set-Cookie', `kc=${key}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7200${PUBLIC_HOST ? '; Secure' : ''}`);
  }
  s.at = now;
  return s;
}
const published = (s) => s.all().filter((a) => !a.draft);

async function sendTests(run) {
  const queue = listResults(db, run.run_id).filter((t) => !t.result_id);
  const save = db.prepare('INSERT INTO results (run_id, test_id, response, handed_off) VALUES (?,?,?,?)');
  const worker = async () => {
    while (queue.length && !active.error) {
      const t = queue.shift();
      try {
        const a = await askAgent([{ role: 'user', content: t.question }]);
        save.run(run.run_id, t.test_id, a.reply, Number(a.handoff));
        if (a.fallbackModel) db.prepare("UPDATE runs SET notes = COALESCE(notes || ' ', '') || ? WHERE run_id = ?").run(`Test ${t.test_id} was answered by ${a.fallbackModel}.`, run.run_id);
      } catch (e) { active.error = `Test ${t.test_id}: ${explainError(e)}`; }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  active.done = true;
}

// Behind the host's proxy every visitor shares one socket address, so use the address the proxy reports.
const visitorOf = (req) => PUBLIC_HOST && (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;
const REFUSED = {
  budget: 'The live chat has reached its daily limit. It opens again tomorrow.',
  visitor: 'You have reached the daily limit for one visitor. Thanks for trying it.',
  busy: 'Several people are chatting right now. Try again in a few seconds.',
};

async function chat(req, _, s) {
  const { conversation, message } = await body(req);
  need(typeof message === 'string' && message.trim(), 'Write a message first.');
  need(message.length <= MAX_CHARS, `Keep your message under ${MAX_CHARS} characters.`);
  const search = (reason) => ({ offline: true, reason, articles: searchArticles(message, published(s)) });
  if (!hasKey()) return search('The AI is off, so this is a simple word search.');
  const c = conversations.get(conversation);
  need(!c.owner || c.owner === s.db, 'Start a new conversation.');
  c.owner = s.db;
  need(!c.ticket, `A person is handling this now. Continue in request #${c.ticket}.`);
  need(!c.busy, 'Wait for the current answer first.');
  need(!conversations.isFull(c), 'This conversation is full. Start a new one.');
  if (PUBLIC_MODE) {
    const refused = limiter.begin(visitorOf(req));
    if (refused === 'busy') throw new BadRequest(REFUSED.busy);
    if (refused) return search(REFUSED[refused]);
  }
  c.busy = true;
  let cost = 0;
  try {
    const question = { role: 'user', content: message.trim() };
    const { cost: paid, ...a } = await askAgent([...c.messages, question], { articles: published(s), ...(PUBLIC_MODE && { maxTokens: PUBLIC_MAX_TOKENS }) });
    cost = paid;
    c.messages.push(question, { role: 'assistant', content: a.reply });
    desk.startChat(s.db, c.id);
    if (a.handoff) c.ticket = ticketFrom(s, c, { topic: a.topic, subject: a.subject, summary: a.summary });
    return { reply: a.reply, handoff: a.handoff, articles: a.articles, conversation: c.id, ticket: c.ticket };
  } catch (e) { cost = failedCost(e, RESERVE); throw e; }
  finally { c.busy = false; if (PUBLIC_MODE) limiter.end(cost); }
}

// Turns a conversation into a ticket, so the customer never has to repeat it.
function ticketFrom(s, c, { topic, subject, summary, extra }) {
  const messages = c.messages.map((m) => ({ kind: m.role === 'user' ? 'customer' : 'ai', body: m.content }));
  if (extra) messages.push({ kind: 'customer', body: extra });
  const id = desk.createTicket(s.db, { topic, subject, summary: summary || null, source: c.messages.length ? 'ai' : 'form', messages });
  desk.linkChat(s.db, c.id, id);
  return id;
}

const needIdle = () => need(!active || active.done, 'A run is already in progress.');
const needKey = () => need(hasKey(), 'Add an API key to the .env file first.');
const start = (run) => { active = { run_id: run.run_id, done: false, error: null }; sendTests(run); return { run_id: run.run_id }; };

const DESK = { topics: Object.fromEntries(Object.entries(desk.TOPICS).map(([k, v]) => [k, v.label])), teams: Object.keys(desk.TEAMS), agents: desk.AGENTS, savedReplies: desk.SAVED_REPLIES, customer: desk.CUSTOMER, tags: desk.TAGS };

const routes = {
  'GET /api/state': (_, __, s) => {
    const frozen = syncTests(db);
    return { hasKey: hasKey(), publicMode: PUBLIC_MODE, maxChars: MAX_CHARS, model: MODEL, version: contentVersion(), articles: published(s), desk: DESK, runs: listRuns(db), active, causes: CAUSES, story: getStory(db, loadFeatured()), frozen,
      tests: db.prepare('SELECT COUNT(*) AS n FROM tests').get().n,
      sets: Object.fromEntries(db.prepare('SELECT test_set, COUNT(*) AS n FROM tests GROUP BY test_set ORDER BY test_set DESC').all().map((x) => [x.test_set, x.n])) };
  },
  'GET /api/results': (_, url) => listResults(db, Number(url.searchParams.get('run')) || 0),
  'GET /api/case-study': () => loadCaseStudy(),
  'GET /api/queries': () => runQueries(loadQueries()),
  'POST /api/chat': chat,
  'GET /api/tickets': (_, url, s) => desk.searchTickets(s.db, Object.fromEntries(url.searchParams)),
  'GET /api/customers': (_, url, s) => desk.listCustomers(s.db, Object.fromEntries(url.searchParams)),
  'GET /api/customer': (_, url, s) => desk.getCustomer(s.db, url.searchParams.get('id')),
  'GET /api/ticket': (_, url, s) => desk.getTicket(s.db, url.searchParams.get('id'), url.searchParams.get('as') === 'customer'),
  'GET /api/report': (_, __, s) => ({ ...desk.report(s.db), queries: runQueriesOn(s.db, loadQueries('support-queries.sql')) }),
  'GET /api/articles': (_, __, s) => s.all(),
  'POST /api/request': async (req, _, s) => {
    const { conversation, topic, message } = await body(req);
    need(typeof message === 'string' && message.length <= MAX_CHARS, `Keep your message under ${MAX_CHARS} characters.`);
    const c = conversations.find(conversation);
    need(!c || (c.owner === s.db && !c.ticket && !c.busy), 'This conversation already has a request, or an answer is on its way.');
    need(c?.messages.length || message.trim(), 'Write a message first.');
    const id = ticketFrom(s, c || { messages: [], id: '' }, { topic, extra: message.trim() });
    if (c) c.ticket = id;
    return { ticket: id };
  },
  'POST /api/ticket/reply': async (req, _, s) => { const b = await body(req); desk.addReply(s.db, b.id, b); return { ok: true }; },
  'POST /api/ticket/update': async (req, _, s) => { const { id, ...changes } = await body(req); desk.updateTicket(s.db, id, changes); return { ok: true }; },
  'POST /api/ticket/escalate': async (req, _, s) => { const b = await body(req); desk.escalate(s.db, b.id, b); return { ok: true }; },
  'POST /api/ticket/tag': async (req, _, s) => { const b = await body(req); desk.setTag(s.db, b.id, b.tag, Boolean(b.on)); return { ok: true }; },
  'POST /api/ticket/rate': async (req, _, s) => { const b = await body(req); desk.rateTicket(s.db, b.id, b.score); return { ok: true }; },
  'POST /api/payment/refund': async (req, _, s) => { const b = await body(req); desk.refundDuplicate(s.db, b.id, b.ticket); return { ok: true }; },
  'POST /api/tickets/reset': (_, __, s) => { desk.resetStore(s.db); return { ok: true }; },
  'POST /api/articles': async (req, _, s) => { const a = s.save(await body(req)); return { slug: a.slug }; },
  'POST /api/runs': async (req) => {
    const { name, set = 'standard' } = await body(req);
    needIdle(); needKey();
    need(typeof name === 'string' && name.trim() && name.length <= 60, 'Give the run a short name, such as "Before fixes".');
    need(SETS.includes(set), 'Choose which questions to send.');
    syncTests(db);
    const today = new Date().toLocaleDateString('sv');
    const r = db.prepare('INSERT INTO runs (run_name, run_date, model, content_version, test_set, test_count) SELECT ?,?,?,?,?, COUNT(*) FROM tests WHERE test_set = ?').run(name.trim(), today, MODEL, contentVersion(), set, set);
    return start({ run_id: Number(r.lastInsertRowid) });
  },
  'POST /api/runs/continue': async (req) => {
    const { run_id } = await body(req);
    needIdle(); needKey();
    const run = db.prepare('SELECT * FROM runs WHERE run_id = ?').get(Number(run_id));
    need(run, 'That run does not exist.');
    need(run.content_version === contentVersion() && run.model === MODEL, 'The articles, guidance or model changed since this run started. Start a new run instead.');
    return start(run);
  },
  'POST /api/runs/reviewed': async (req) => {
    const { run_id } = await body(req);
    try { reviewRun(db, Number(run_id), new Date().toLocaleDateString('sv')); } catch (e) { throw new BadRequest(e.message); }
    return { ok: true };
  },
  'POST /api/mark': async (req) => {
    const { result_id, passed, cause } = await body(req);
    try { markResult(db, Number(result_id), passed, cause); } catch (e) { throw new BadRequest(e.message); }
    return { ok: true };
  },
};

// Visitors can use the support desk, but never run or mark tests.
if (PUBLIC_MODE) for (const r of ['POST /api/runs', 'POST /api/runs/continue', 'POST /api/runs/reviewed', 'POST /api/mark']) delete routes[r];

const server = http.createServer(async (req, res) => {
  const send = (code, type, data) => {
    res.writeHead(code, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'" });
    res.end(data);
  };
  try {
    if (req.url === '/healthz') return send(200, 'text/plain', 'ok');
    // Only the app's own address may use it, because it can spend API credit.
    const hosts = PUBLIC_HOST ? [PUBLIC_HOST] : [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
    const origin = req.headers.origin;
    if (!hosts.includes(req.headers.host) || (origin && !hosts.some((h) => origin === `${PUBLIC_HOST ? 'https' : 'http'}://${h}`))) return send(403, 'text/plain', 'Not allowed');
    const url = new URL(req.url, `http://${req.headers.host}`);
    const route = routes[`${req.method} ${url.pathname}`];
    if (route) return send(200, 'application/json', JSON.stringify(await route(req, url, sessionOf(req, res))));
    if (req.method !== 'GET' || url.pathname.startsWith('/api/')) return send(404, 'application/json', '{"error":"Not found"}');
    const file = path.join(PUBLIC, path.normalize(url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(404, 'text/plain', 'Page not found');
    send(200, TYPES[path.extname(file)] || 'application/octet-stream', fs.readFileSync(file));
  } catch (err) {
    const e = err instanceof RangeError ? new BadRequest(err.message) : err; // rules in tickets.js and content.js
    if (!(e instanceof BadRequest)) console.error(explainError(e));
    send(e instanceof BadRequest ? 400 : 500, 'application/json', JSON.stringify({ error: PUBLIC_MODE && !(e instanceof BadRequest) ? 'The AI is not available right now. Try again later.' : explainError(e) }));
  }
});
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `KindCounter is already running at http://localhost:${PORT}` : e.message);
  process.exit(1);
});
server.listen(PORT, PUBLIC_HOST ? '0.0.0.0' : '127.0.0.1', () => console.log(`KindCounter${PUBLIC_MODE ? ' (visitor version)' : ''} is open at ${PUBLIC_HOST ? `https://${PUBLIC_HOST}` : `http://localhost:${PORT}`}\nAI agent: ${hasKey() ? MODEL : 'off (no API key yet)'}\nPress Ctrl+C to stop.`));
