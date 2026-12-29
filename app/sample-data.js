import { PROBLEMS, CLIENTS, SECOND, THANKS, UNHAPPY } from './sample-words.js';
// Invents BillHazel's customers, payments, tickets and ratings. Every person, business and email is made up.
// The same seed always gives the same data, placed in the 90 days before today.
const HOUR = 3_600_000, DAY = 24 * HOUR, MIN = 60_000;
const iso = (ms) => new Date(ms).toISOString();
export const PRICES = { Free: 0, Solo: 9, Studio: 19 };
export const TAGS = ['double charge', 'refund', 'bounced invoice', 'password email', 'reminders', 'unpaid status', 'plan question', 'tax lines', 'account owner', 'security check', 'feature request'];

function randomizer(seed) {
  const next = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, between: (a, b) => a + next() * (b - a), pick: (list) => list[Math.floor(next() * list.length)], chance: (p) => next() < p };
}

const PLACES = [
  ['Mexico', 'es', 'Valeria Rodrigo Ximena Emilio Regina Iván', 'Cárdenas Montaño Zúñiga Olvera Barragán'],
  ['Colombia', 'es', 'Juliana Andrés Manuela Santiago Catalina', 'Ospina Restrepo Quintero Arango Cardona'],
  ['Chile', 'es', 'Fernanda Matías Antonia Vicente Josefa', 'Fuenzalida Araya Sepúlveda Riquelme Tapia'],
  ['Argentina', 'es', 'Julieta Bruno Malena Facundo Agustina', 'Ferreyra Ledesma Bianchi Acosta Quiroga'],
  ['Spain', 'es', 'Nuria Álvaro Leire Marcos Irene', 'Ferrer Iglesias Soler Vidal Navarro'],
  ['United States', 'en', 'Maya Owen Tessa Caleb Jordan Paige', 'Whitlock Brandt Hollis Mercer Tran'],
  ['Canada', 'en', 'Elise Graham Priyanka Lucas Noémie', 'Fraser Bouchard Dhillon MacLeod Pelletier'],
  ['United Kingdom', 'en', 'Imogen Callum Zara Rhys Freya', 'Ashdown Pritchard Hussain Lockwood Doyle'],
  ['Germany', 'en', 'Lena Felix Hannah Moritz Clara', 'Krüger Vogel Seidel Brandner Lorenz'],
  ['India', 'en', 'Ananya Rohan Kavya Arjun Meera', 'Kulkarni Bhatt Iyer Chawla Nambiar'],
  ['Nigeria', 'en', 'Chidera Tunde Ngozi Emeka Folake', 'Adeyemi Eze Balogun Nwosu Okonkwo'],
  ['Australia', 'en', 'Matilda Angus Isla Harvey Poppy', 'Whitford Nolan Carrick Baines Langley'],
].map(([country, lang, first, last]) => ({ country, lang, first: first.split(' '), last: last.split(' ') }));
const WORK = { en: ['Design', 'Photography', 'Translations', 'Web Studio', 'Consulting', 'Copywriting', 'Illustration', 'Bookkeeping', 'Events'], es: ['Diseño', 'Fotografía', 'Traducciones', 'Estudio Web', 'Consultoría', 'Redacción', 'Ilustración', 'Eventos'] };

// People behind the hand-written tickets. "paid" is how many days ago their last payment was.
const KNOWN = [
  ['Ana Rojas', 'Rojas Diseño', 'Chile', 'Solo', 290, 2, true], ['Tomás Vidal', 'Vidal Traducciones', 'Argentina', 'Solo', 210, 11], ['Grace Lindqvist', 'Lindqvist Illustration', 'Sweden', 'Solo', 160, 1, true],
  ['Kofi Mensah', 'Mensah Web Studio', 'Ghana', 'Studio', 320, 8], ['Lucía Paredes', 'Paredes Eventos', 'Peru', 'Free', 60, null], ['Noah Becker', 'Becker & Team', 'Germany', 'Studio', 380, 17],
  ['Amara Okafor', 'Okafor Consulting', 'Nigeria', 'Solo', 240, 6], ['Jonas Weber', 'Weber Photography', 'Austria', 'Solo', 180, 14], ['Camila Suárez', 'Suárez Redacción', 'Uruguay', 'Solo', 130, 20],
  ['Ravi Menon', 'Menon Copywriting', 'India', 'Solo', 200, 9], ['Elena Petrova', 'Petrova Studio', 'Bulgaria', 'Free', 300, null],
];

// How often each problem in sample-words.js appears.
const WEIGHTS = [5, 5, 4, 5, 4, 2, 2, 4, 1, 2, 1];
// Hand-written tickets: [hours ago, customer, topic, tag, subject, message, [[minutes later, kind, body], ...], final status, rating]
const WRITTEN = [
  [0.4, 'Tomás Vidal', 'security', 'security check', 'My bank account on the invoice is wrong', 'The bank details on my last two invoices are not mine and I never changed them. One client is about to pay today.', [], 'open'],
  [1.2, 'Grace Lindqvist', 'billing', 'double charge', 'Charged twice this month', 'I see two charges of $9 from BillHazel on the same day. Can you check?', [], 'open'],
  [2.5, 'Kofi Mensah', 'bug', 'bounced invoice', 'Invoice bounced twice, address is correct', 'I checked the address with my client by phone. It has bounced two times now.', [[35, 'reply', 'Thanks for checking the address. Could you send me the invoice number so I can look at the bounce message?'], [70, 'customer', 'Sure, it is invoice 2043.']], 'open'],
  [5, 'Lucía Paredes', 'question', 'tax lines', '¿Puedo poner dos impuestos en una factura?', 'Hola, necesito agregar dos impuestos distintos en la misma factura. No lo encontré en la ayuda.', [], 'open'],
  [26, 'Noah Becker', 'account', 'account owner', 'Our owner left the company', 'The account owner no longer works here. I need to become the owner to change our plan.', [[50, 'reply', 'I can help with that. First we need to confirm who you are. Can you write to us from the company email address on the account?']], 'waiting'],
  [30, 'Amara Okafor', 'bug', 'reminders', 'Reminders went out for a paid invoice', 'My client got a reminder yesterday, but I marked the invoice as paid last week.', [[90, 'note', 'Reproduced on a test account: the reminder was already queued when the invoice was marked as paid.'], [95, 'reply', 'You are right, and I am sorry about that. I could reproduce it and passed it to our technical team. I will write here when it is fixed.']], 'waiting'],
  [50, 'Jonas Weber', 'billing', 'refund', 'Refund for last month', 'I forgot to cancel and did not use BillHazel last month. Can I get the money back?', [[120, 'reply', 'I checked your account. Because this is not your first paid month, our rule does not allow a refund. I cancelled the next payment as you asked, and you keep Solo until your billing month ends.'], [180, 'customer', 'Not what I hoped for, but thanks for the clear answer.']], 'solved', 3],
  [54, 'Camila Suárez', 'bug', 'password email', 'No me llega el correo de contraseña', 'Pedí el correo tres veces y ya revisé spam.', [[40, 'reply', 'Ya hiciste los pasos correctos. Tu proveedor estaba bloqueando nuestro correo. Lo desbloqueamos, ¿puedes pedirlo una vez más?'], [65, 'customer', '¡Ahora sí llegó! Gracias.']], 'solved', 5],
  [74, 'Ravi Menon', 'question', 'reminders', 'Can I change the reminder days?', 'I want reminders 5 days before the due date and not 3.', [[200, 'reply', 'The days are fixed for now: 3 days before, the due date and 7 days after. You can change the message. I have shared your request with the product team.']], 'solved'],
  [98, 'Elena Petrova', 'billing', 'refund', 'Charged after cancelling', 'I cancelled last week and was charged yesterday.', [[75, 'reply', 'I checked and the charge was our mistake. A teammate approved a full refund of $19 today.'], [130, 'customer', 'Thank you for the quick help.']], 'solved', 4],
];

export function fillSampleData(db, { TOPICS, TEAMS, REPLY_HOURS, addWorkingHours }, now = Date.now()) {
  const r = randomizer(2027), people = [], payments = [], tickets = [];
  const email = (name) => `${name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z]+/g, '.')}@example.com`;
  const add = (p) => { people.push({ id: people.length + 1, email: email(p.name), ...p }); };
  for (const [name, business, country, plan, joined, paid, twice] of KNOWN) add({ name, business, country, plan, joined: now - joined * DAY, paid, twice, known: true });
  const used = new Set(people.map((p) => p.name));
  while (people.length < 120) {
    const place = r.pick(PLACES), last = r.pick(place.last), name = `${r.pick(place.first)} ${last}`;
    if (used.has(name)) continue;
    used.add(name);
    const plan = r.chance(0.22) ? 'Free' : r.chance(0.62) ? 'Solo' : 'Studio';
    add({ name, business: `${last} ${r.pick(WORK[place.lang])}`, country: place.country, lang: place.lang, plan, joined: now - Math.round(r.between(25, 420)) * DAY, paid: plan === 'Free' ? null : Math.floor(r.between(1, 29)) });
  }
  // Two customers were charged twice and haven't noticed. The report finds them.
  people.filter((p) => !p.known && p.plan !== 'Free' && now - p.joined > 90 * DAY).slice(3, 5).forEach((p) => { p.twice = true; });

  const pay = (p, at, status = 'paid', plan = p.plan) => { const x = { customer: p.id, at, amount: PRICES[plan], status }; payments.push(x); return x; };
  for (const p of people) {
    if (p.paid == null) continue;
    const d = new Date(now - p.paid * DAY), hour = 6 + (p.id % 12);
    for (let k = 0; k < 9; k++) {
      const at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - k, k ? Math.min(d.getUTCDate(), 28) : d.getUTCDate(), hour, p.id % 60);
      if (at < p.joined + 14 * DAY || at > now) break;
      if (r.chance(0.04)) pay(p, at - 2 * DAY, 'failed');
      pay(p, at);
      if (k === 0 && p.twice) pay(p, at + 3 * MIN);
    }
  }
  const elena = people.find((p) => p.name === 'Elena Petrova');
  for (const [ago, status] of [[5, 'refunded'], [36, 'paid'], [66, 'paid'], [97, 'paid']]) pay(elena, now - ago * DAY, status, 'Studio');

  const byName = new Map(people.map((p) => [p.name, p]));
  for (const [ago, name, topic, tag, subject, message, thread, status, rating] of WRITTEN) {
    const at = now - ago * HOUR;
    tickets.push({ at, person: byName.get(name), topic, tag, subject, message, status, rating, thread: thread.map(([m, kind, body]) => [at + m * MIN, kind, body]) });
  }
  const others = people.filter((p) => !p.known), total = WEIGHTS.reduce((a, b) => a + b, 0);
  while (tickets.length < 400) {
    const fresh = tickets.length < WRITTEN.length + 5;
    // A few customers write much more often than the rest.
    const person = r.chance(0.25) ? others[Math.floor(r.between(0, 12))] : r.pick(others), lang = person.lang === 'es' && r.chance(0.8) ? 'es' : 'en';
    let n = r.between(0, total), i = 0;
    while ((n -= WEIGHTS[i]) > 0) i++;
    if (person.id % 5 === 0 && r.chance(0.5)) i = person.id % 3; // some have a problem that keeps coming back
    const [topic, tag, paidOnly, words, notes] = PROBLEMS[i];
    let at = now - (fresh ? r.between(0.3, 5) * HOUR : r.between(1, 90) * DAY);
    if (!fresh) { // most people write on weekdays, between 7:00 and 21:00 (UTC-4)
      const local = Math.floor((at - 4 * HOUR) / DAY) * DAY, weekend = [0, 6].includes(new Date(local).getUTCDay());
      if (weekend && r.chance(0.75)) continue;
      at = local + 4 * HOUR + (r.chance(0.8) ? r.between(8, 18) : r.between(7, 21)) * HOUR;
    }
    if (at > now - (fresh ? 0 : HOUR) || at < person.joined + DAY || (paidOnly && person.plan === 'Free')) continue;
    if (tag === 'refund' && at < person.joined + 60 * DAY) continue;
    if (tag === 'double charge') {
      if (fresh || person.twice) continue;
      const first = payments.findLast((x) => x.customer === person.id && x.status === 'paid' && x.at < at && at - x.at < 40 * DAY);
      if (!first || now - first.at < 5 * DAY) continue;
      at = first.at + r.between(4, 30) * HOUR;
      payments.push({ ...first, at: first.at + 4 * MIN, status: 'refunded' });
    }
    const number = Math.round(r.between(1010, 2990)), client = r.pick(CLIENTS), fill = (x) => x.replaceAll('{n}', number).replaceAll('{c}', client);
    const asks = words[lang].ask.filter((x) => !x[3] || (x[3][0] === '!' ? person.plan !== x[3].slice(1) : person.plan === x[3])), [title, text, fits] = r.pick(asks);
    const subject = fill(title), message = fill(text), reply = fill(typeof fits === 'string' ? fits : words[lang].reply[r.pick(fits)]);
    const age = (now - at) / DAY, { priority } = TOPICS[topic];
    // Replies get faster over the three months, but some are always late.
    const late = r.chance(0.05 + age / 450), share = late ? r.between(1.1, 2.2) : r.between(0.1, 0.35 + age / 150);
    const replied = addWorkingHours(at, REPLY_HOURS[priority] * share), t = { at, person, topic, tag, subject, message, thread: [], status: 'open' };
    if (!fresh && replied < now) {
      if (notes.length && r.chance(0.3)) t.thread.push([replied - 5 * MIN, 'note', r.pick(notes)]);
      t.thread.push([replied, 'reply', reply]);
      let last = replied;
      // About a third need a second round.
      if (tag === 'account owner' || r.chance(0.35)) { // the owner always has to confirm first
        const [again, answer] = r.pick((SECOND[tag] ?? SECOND[topic])[lang]), asked = last + r.between(0.3, 20) * HOUR, solved = addWorkingHours(asked, r.between(0.3, 5));
        if (asked < now) { t.thread.push([asked, 'customer', again]); last = asked; }
        if (solved < now) { t.thread.push([solved, 'reply', answer]); last = solved; } else if (last === asked) { t.status = 'open'; tickets.push(t); continue; }
      }
      const back = last + r.between(0.3, 9) * HOUR;
      t.status = back < now && (age > 6 ? r.chance(0.98) : r.chance(0.7)) ? 'solved' : 'waiting';
      if (t.status === 'solved') {
        // Late answers, refused refunds and missing password emails leave people less happy.
        const sour = late || r.chance({ refund: 0.6, 'password email': 0.4, reminders: 0.3 }[tag] ?? 0.08);
        if (r.chance(0.5)) t.thread.push([back, 'customer', r.pick((sour && r.chance(0.6) ? UNHAPPY : THANKS)[lang])]);
        else t.closed = back;
        if (r.chance(0.52)) t.rating = sour ? r.pick([1, 2, 2, 3, 3, 4]) : r.pick([5, 5, 5, 5, 4, 4, 4, 3]);
      }
      if (topic === 'question' && r.chance(0.08)) t.escalated = replied + 10 * MIN;
    }
    tickets.push(t);
  }

  const insert = (table, cols) => { const q = db.prepare(`INSERT INTO ${table} (${cols}) VALUES (${cols.split(',').map(() => '?')})`); return (...v) => q.run(...v); };
  const customer = insert('customers', 'customer_id,name,business,email,country,plan,joined_on');
  const payment = insert('payments', 'customer_id,paid_on,amount,status');
  const ticket = insert('tickets', 'ticket_id,customer_id,subject,customer,topic,priority,team,assignee,status,source,created_at,reply_due,first_reply_at,escalated_at,solved_at');
  const message = insert('messages', 'ticket_id,kind,author,body,created_at'), label = insert('ticket_tags', 'ticket_id,tag'), rate = insert('ratings', 'ticket_id,score,rated_at');
  db.exec('BEGIN');
  for (const p of people) customer(p.id, p.name, p.business, p.email, p.country, p.plan, iso(p.joined).slice(0, 10));
  for (const x of payments.sort((a, b) => a.at - b.at)) payment(x.customer, iso(x.at), x.amount, x.status);
  tickets.sort((a, b) => a.at - b.at).forEach((t, i) => {
    const id = 1001 + i, { priority, team, label: name } = TOPICS[t.topic], person = t.person.name, reply = t.thread.find((m) => m[1] === 'reply'), end = t.closed ?? t.thread.at(-1)?.[0];
    const now_ = t.escalated ? 'Technical' : team;
    ticket(id, t.person.id, t.subject, person, t.topic, priority, now_, t.thread.length ? TEAMS[now_] : null, t.status, 'form', iso(t.at), iso(addWorkingHours(t.at, REPLY_HOURS[priority])), reply ? iso(reply[0]) : null, t.escalated ? iso(t.escalated) : null, t.status === 'solved' ? iso(end) : null);
    message(id, 'customer', person, t.message, iso(t.at));
    message(id, 'event', 'KindCounter', `Sent to ${team} as ${priority} because the topic is "${name}".`, iso(t.at));
    const first = t.thread.findIndex((m) => m[1] === 'reply');
    t.thread.forEach(([at, kind, body], k) => {
      message(id, kind, kind === 'customer' ? person : TEAMS[team], body, iso(at));
      if (t.escalated && k === first) message(id, 'event', TEAMS[team], `Escalated from ${team} to Technical (${TEAMS.Technical}). Reason: please confirm this works as expected.`, iso(t.escalated));
    });
    label(id, t.tag);
    if (t.rating) rate(id, t.rating, iso(end + 5 * MIN));
  });
  db.exec('COMMIT');
}
