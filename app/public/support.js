// The support desk: the customer side (BillHazel) and the support team side (KindCounter).
import { main, h, api, head, show, errorBox, markdown, fact, bars, chart, rowsOf } from './ui.js';

const when = (iso) => new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const options = (list, current) => list.map(([v, l]) => h('option', { value: v, selected: v === current }, l));
// Runs an action, shows any error next to it and never sends the same form twice.
const guard = (box, fn) => async (e) => {
  e?.preventDefault();
  const button = e?.submitter || e?.currentTarget;
  if (button?.disabled) return;
  if (button && 'disabled' in button) button.disabled = true;
  try { box.replaceChildren(); await fn(e); } catch (err) { box.replaceChildren(errorBox(err)); }
  if (button && 'disabled' in button) button.disabled = false;
};

/* ---------- Customer side ---------- */
const shop = (state, title, text) => [h('div', { cls: 'shop' }, h('a', { href: '#/help' }, 'BillHazel Help Center'), h('span', { cls: 'small' }, `You are playing ${state.desk.customer}, a freelance designer`)), title && head(title, text)];
const initials = (name) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const face = (name, kind) => h('span', { cls: `face ${kind}`, 'aria-hidden': 'true' }, kind === 'ai' ? h('img', { src: '/bell.svg', alt: '', width: 19, height: 19 }) : initials(name));

export function helpPage({ state, id }) {
  const a = state.articles.find((x) => x.slug === id);
  const ask = h('div', { cls: 'card row spread' }, h('div', {}, h('h2', {}, a ? 'Still need help?' : 'Can\'t find it?'), h('p', { cls: 'muted' }, 'The AI agent answers right away and passes you to a person when needed.')), h('a', { cls: 'button', href: '#/chat' }, 'Ask a question'));
  if (a) return show(shop(state, a.title), h('article', { cls: 'card article' }, markdown(a.body)), ask, h('p', {}, h('a', { href: '#/help' }, 'All articles')));
  const flat = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const list = h('ul', { cls: 'list grid' }), status = h('p', { cls: 'muted small', role: 'status' });
  const draw = (q) => {
    const words = flat(q).split(/\s+/).filter(Boolean);
    const found = state.articles.filter((x) => words.every((w) => flat(`${x.title} ${x.body}`).includes(w)));
    list.replaceChildren(...found.map((x) => h('li', {}, h('a', { href: `#/help/${x.slug}` }, x.title))));
    status.textContent = !words.length ? '' : found.length ? `${found.length} found` : 'No article has all those words. Try fewer words, or ask a question below.';
  };
  draw('');
  show(shop(state), h('div', { cls: 'hero' }, h('h1', {}, 'How can we help?'), h('label', {}, 'Search the articles', h('input', { type: 'search', placeholder: 'For example: refund', oninput: (e) => draw(e.target.value) }))), status, list, ask);
}

const STARTERS = [['en', 'My client paid, but the invoice still says unpaid.'], ['es', 'Me cobraron dos veces este mes. ¿Me devuelven el dinero?'], ['en', 'I already checked spam and my password email still hasn\'t arrived.']];
let chat = [], conversation, ticket;
export function chatPage({ state, live }) {
  const log = h('div', { cls: 'chat', role: 'log', 'aria-live': 'polite' }), foot = h('div', { cls: 'head foot' }), problem = h('div');
  const links = (slugs) => slugs.map((s) => state.articles.find((a) => a.slug === s)).filter(Boolean).map((a) => h('li', {}, h('a', { href: `#/help/${a.slug}` }, a.title)));
  const draw = () => {
    log.replaceChildren(...(chat.length ? chat.map((m) => h('div', { cls: `msg ${m.role === 'user' ? 'me' : ''}` },
      face(state.desk.customer, m.role === 'user' ? '' : 'ai'),
      m.error ? errorBox(m.error) : m.waiting ? h('div', { cls: 'says ai typing', role: 'status', 'aria-label': 'The AI agent is writing' }, h('i'), h('i'), h('i')) : h('div', { cls: `says ${m.role === 'user' ? '' : 'ai'}` }, m.content),
      m.articles?.length > 0 && h('div', { cls: 'small' }, h('span', { cls: 'muted' }, m.offline ? 'Closest articles' : 'Articles used'), h('ul', { cls: 'list' }, links(m.articles)))))
      : [h('p', { cls: 'muted' }, 'Write as a customer would, in English or Spanish, or try one of these:'),
        h('div', { cls: 'starters' }, STARTERS.map(([lang, q]) => h('button', { type: 'button', cls: 'plain', lang, onclick: () => { const box = foot.querySelector('#q'); box.value = q; box.form.requestSubmit(); } }, q)))]));
    drawFoot();
  };
  const reset = () => { chat = []; conversation = ticket = undefined; draw(); };
  function drawFoot() {
    if (ticket) return foot.replaceChildren(h('div', { cls: 'notice' }, h('strong', {}, `Request #${ticket} was created. `), 'A person will continue from here, and can read this conversation.'),
      h('div', { cls: 'row' }, h('a', { cls: 'button', href: `#/request/${ticket}` }, 'See your request'), h('a', { cls: 'button plain', href: `#/inbox/${ticket}` }, 'See it as the support team'), h('button', { type: 'button', cls: 'plain', onclick: reset }, 'New conversation')));
    const box = h('textarea', { rows: 2, id: 'q', maxlength: state.maxChars, placeholder: 'For example: my client didn\'t get my invoice' });
    const send = h('button', {}, 'Send');
    const submit = async (e) => {
      e?.preventDefault();
      const text = box.value.trim();
      if (!text || send.disabled) return;
      const convo = chat;
      convo.push({ role: 'user', content: text });
      const wait = { role: 'assistant', content: '', waiting: true };
      convo.push(wait); draw();
      foot.querySelectorAll('button, textarea, select').forEach((x) => { x.disabled = true; });
      try {
        const a = await api('chat', { conversation, message: text });
        wait.waiting = false;
        Object.assign(wait, a.offline
          ? { offline: true, content: a.articles.length ? `${a.reason} These articles may help.` : `${a.reason} No article matched your words.`, articles: a.articles.map((x) => x.slug) }
          : { content: a.reply, articles: a.articles });
        if (convo === chat) { conversation = a.conversation || conversation; ticket = a.ticket; }
      } catch (err) { wait.error = err; }
      if (convo === chat && live()) { draw(); document.querySelector('#q')?.focus(); }
    };
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) submit(e); });
    const topic = h('select', { required: true }, h('option', { value: '' }, 'Choose a topic'), options(Object.entries(state.desk.topics)));
    // Without the AI there is no conversation on the server, so send what the customer wrote.
    const mine = () => conversation ? '' : chat.filter((m) => m.role === 'user').map((m) => m.content).join('\n').slice(-state.maxChars);
    foot.replaceChildren(h('form', { cls: 'ask', onsubmit: submit }, h('label', { for: 'q' }, 'Your message', box), send),
      ...(chat.length ? [h('form', { cls: 'row end', onsubmit: guard(problem, async () => { ticket = (await api('request', { conversation, topic: topic.value, message: mine() })).ticket; if (live()) draw(); }) },
        h('label', {}, 'Prefer a person?', topic), h('button', { cls: 'plain' }, 'Send a request'), h('button', { type: 'button', cls: 'plain', onclick: reset }, 'New conversation'))] : []));
  }
  show(shop(state, 'Ask a question'),
    state.hasKey ? state.publicMode && h('p', { cls: 'notice' }, 'Please don\'t enter personal information. Messages are sent to Anthropic\'s Claude API, which may keep them for 30 days.')
      : h('p', { cls: 'notice' }, h('strong', {}, 'The AI is off. '), 'For now, this page suggests articles and you can still send a request to a person.'),
    h('section', { cls: 'card chatbox' }, h('header', {}, face('AI', 'ai'), h('div', {}, h('h2', {}, 'BillHazel assistant'), h('p', {}, 'You are talking to an AI. It can pass you to a person.'))), log, foot, problem));
  draw();
}

const bubble = (m, own) => m.kind === 'event' ? h('p', { cls: 'event' }, `${m.body} `, h('span', { cls: 'muted' }, when(m.created_at)))
  : h('div', { cls: `msg ${own(m) ? 'me' : ''}` }, face(m.author, m.kind === 'ai' ? 'ai' : m.kind === 'customer' ? '' : 'team'), h('span', { cls: 'small muted' }, `${m.author}${m.kind === 'note' ? ', private note' : ''}, ${when(m.created_at)}`), h('div', { cls: `says ${m.kind}` }, m.body));

export async function requestPage({ state, id, again, live }) {
  const t = await api(`ticket?as=customer&id=${encodeURIComponent(id)}`);
  if (!live()) return;
  const box = h('textarea', { rows: 3, maxlength: 1500, required: true }), problem = h('div');
  const status = { open: t.first_reply_at ? 'The team is working on it' : `First reply by ${when(t.reply_due)}`, waiting: 'Waiting for your reply', solved: 'Solved' }[t.status];
  show(shop(state, `Request #${t.ticket_id}`, t.subject),
    h('section', { cls: 'card' }, h('div', { cls: 'row' }, h('span', { cls: 'tag' }, status)), h('div', { cls: 'chat' }, t.messages.map((m) => bubble(m, (x) => x.kind === 'customer'))),
      h('form', { cls: 'ask', onsubmit: guard(problem, async () => { await api('ticket/reply', { id: t.ticket_id, as: 'customer', body: box.value }); await again(); }) }, h('label', {}, t.status === 'solved' ? 'Reply to reopen it' : 'Your reply', box), h('button', {}, 'Send')), problem),
    h('p', {}, h('a', { href: `#/inbox/${t.ticket_id}` }, 'See it as the support team')));
}

/* ---------- Support team side ---------- */
let filter = 'open', draft = {};
const dueTag = (t) => {
  if (t.status === 'solved') return h('span', { cls: 'tag' }, 'Solved');
  if (t.first_reply_at) return h('span', { cls: 'tag' }, t.status === 'waiting' ? 'Waiting for customer' : 'Needs a reply');
  const late = Date.parse(t.reply_due) < Date.now();
  return h('span', { cls: `tag ${late ? 'fail' : 'wait'}` }, late ? `Late since ${when(t.reply_due)}` : `Reply by ${when(t.reply_due)}`);
};

export async function inboxPage({ state, id, again, live }) {
  const all = await api('tickets');
  const views = { open: ['Needs reply', (t) => t.status === 'open'], waiting: ['Waiting', (t) => t.status === 'waiting'], solved: ['Solved', (t) => t.status === 'solved'], escalated: ['Escalated', (t) => t.escalated_at], all: ['All', () => true] };
  const chosen = all.find((t) => String(t.ticket_id) === id);
  const list = all.filter(views[filter][1]);
  const pick = chosen || (innerWidth > 760 ? list[0] : null);
  const t = pick && await api(`ticket?id=${pick.ticket_id}`);
  if (!live()) return;
  const problem = h('div');
  show(h('div', { cls: 'row spread' }, head('Inbox', 'BillHazel\'s tickets, with the most urgent deadline first.'),
    h('button', { type: 'button', cls: 'plain', onclick: guard(problem, async () => { if (confirm('Delete your changes and bring back the 10 sample tickets?')) { await api('tickets/reset', {}); draft = {}; location.hash === '#/inbox' ? await again() : location.hash = '#/inbox'; } }) }, 'Reset sample tickets')), id && !chosen && h('p', { cls: 'notice', role: 'status' }, `Ticket ${id} does not exist. It may have been removed when the sample tickets were reset.`), problem,
    h('div', { cls: `split inbox ${chosen ? 'chosen' : ''}` },
      h('div', { cls: 'head listing' },
        h('div', { cls: 'row tabs', role: 'group', 'aria-label': 'Filter tickets' }, Object.entries(views).map(([k, [label, f]]) => h('button', { type: 'button', cls: k === filter ? '' : 'plain', 'aria-pressed': String(k === filter), onclick: () => { filter = k; location.hash === '#/inbox' ? again() : location.hash = '#/inbox'; } }, `${label} ${all.filter(f).length}`))),
        list.length ? h('ul', { cls: 'list tickets' }, list.map((x) => h('li', {}, h('a', { cls: 'ticket', href: `#/inbox/${x.ticket_id}`, 'aria-current': x.ticket_id === pick?.ticket_id && 'true' },
          h('b', { cls: x.priority }, x.ticket_id), h('span', {}, h('q', {}, x.subject), h('em', {}, `${x.customer}, ${x.team}${x.priority === 'urgent' ? ', urgent' : ''}`), dueTag(x)))))) : h('p', { cls: 'muted' }, 'No tickets here.')),
      t ? ticketDetail(state, t, again) : h('p', { cls: 'muted' }, 'Choose a ticket.')));
}

function ticketDetail(state, t, again) {
  const problem = h('div'), act = (fn) => guard(problem, fn), post = async (path, data) => { await api(path, { id: t.ticket_id, ...data }); await again(); };
  const saved = draft[t.ticket_id] ??= { as: 'reply', body: '' };
  const box = h('textarea', { rows: 4, maxlength: 1500, required: true, value: saved.body, oninput: (e) => { saved.body = e.target.value; } });
  const as = h('select', { onchange: (e) => { saved.as = e.target.value; send.textContent = saved.as === 'note' ? 'Save note' : 'Send reply'; } }, options([['reply', 'Reply to customer'], ['note', 'Private note']], saved.as));
  const send = h('button', {}, saved.as === 'note' ? 'Save note' : 'Send reply');
  const macro = h('select', { onchange: (e) => { const r = state.desk.savedReplies[e.target.value]; if (r) { box.value = saved.body = box.value.trim() ? `${box.value.trim()}\n\n${r.body}` : r.body; box.focus(); } e.target.value = ''; } }, h('option', { value: '' }, 'Choose one'), state.desk.savedReplies.map((r, i) => h('option', { value: i }, r.title)));
  const field = (label, name, list, current) => h('label', {}, label, h('select', { onchange: act((e) => post('ticket/update', { [name]: e.target.value || null })) }, options(list, current ?? '')));
  const team = h('select', { required: true }, h('option', { value: '' }, 'Choose a team'), state.desk.teams.filter((x) => x !== t.team).map((x) => h('option', { value: x }, x)));
  const reason = h('input', { required: true, maxlength: 500, placeholder: 'What they need to do, and why' }), urgent = h('input', { type: 'checkbox' });
  const props = [field('Status', 'status', [['open', 'Open'], ['waiting', 'Waiting'], ['solved', 'Solved']], t.status), field('Priority', 'priority', ['urgent', 'normal', 'low'].map((p) => [p, cap(p)]), t.priority),
      field('Assigned to', 'assignee', [['', 'Nobody'], ...state.desk.agents.map((a) => [a, a])], t.assignee), h('div', { cls: 'only' }, h('strong', {}, 'Team'), h('span', {}, t.team))];
  const escalate = h('details', {}, h('summary', {}, 'Escalate ticket'), h('form', { cls: 'head', onsubmit: act(() => post('ticket/escalate', { team: team.value, reason: reason.value, urgent: urgent.checked })) },
      h('label', {}, 'Team', team), h('label', {}, 'Reason', reason), h('label', { cls: 'tick' }, urgent, h('span', {}, 'Make it urgent')), h('div', { cls: 'row' }, h('button', { cls: 'plain' }, 'Escalate'))));
  return h('section', { cls: 'card detail', 'aria-label': `Ticket ${t.ticket_id}` },
    h('header', {}, h('a', { cls: 'back', href: '#/inbox' }, 'Back to the list'), h('div', { cls: 'row' }, h('h2', {}, t.subject), dueTag(t), t.escalated_at && h('span', { cls: 'tag wait' }, 'Escalated')),
    h('p', { cls: 'small muted' }, `#${t.ticket_id} from ${t.customer}, ${state.desk.topics[t.topic]}, ${t.source === 'ai' ? 'after talking to the AI agent' : 'sent as a request'}`)),
    h('div', { cls: 'work' }, h('div', { cls: 'convo' }, t.summary && h('div', { cls: 'notice' }, h('strong', {}, 'AI summary: '), t.summary),
    h('div', { cls: 'chat thread' }, t.messages.map((m) => bubble(m, (x) => ['ai', 'reply', 'note'].includes(x.kind)))),
    h('form', { cls: 'head reply', onsubmit: act(async () => { const data = { as: as.value, body: box.value }; await api('ticket/reply', { id: t.ticket_id, ...data }); delete draft[t.ticket_id]; await again(); }) },
      h('div', { cls: 'fields' }, h('label', {}, 'Type', as), h('label', {}, 'Saved reply', macro)), h('label', {}, 'Message', box), h('div', { cls: 'row' }, send)), problem), h('div', { cls: 'props' }, props, escalate)));
}

export async function articlesPage({ state, id, live }) {
  const all = await api('articles');
  if (!live()) return;
  const a = all.find((x) => x.slug === id), isNew = id === 'new', problem = h('div');
  const title = h('input', { value: a?.title || '', maxlength: 120, required: true });
  const preview = h('div', { cls: 'article card' });
  const draw = () => preview.replaceChildren(...(body.value.trim() ? markdown(body.value.replace(/\r\n/g, '\n')) : [h('p', { cls: 'muted' }, 'The preview appears here.')]));
  const body = h('textarea', { rows: 16, maxlength: 3000, required: true, value: a?.body || (isNew ? '**Short answer:** \n\n**Steps**\n1. \n\n**If it still doesn\'t work:** ' : ''), oninput: () => draw() });
  const live_ = h('input', { type: 'checkbox', checked: a ? !a.draft : false });
  const done = h('p', { role: 'status', cls: 'small' });
  draw();
  show(h('div', { cls: 'row spread' }, head('Articles', state.publicMode ? 'What customers read and the AI agent uses. Your edits are visible only to you.' : 'What customers read and the AI agent uses. Saving changes the real files.'), h('a', { cls: 'button', href: '#/articles/new' }, 'New article')),
    h('div', { cls: 'split' },
      h('ul', { cls: 'list' }, all.map((x) => h('li', {}, h('a', { href: `#/articles/${x.slug}`, 'aria-current': x === a && 'true' }, x.title, x.draft && h('span', { cls: 'tag wait inline' }, 'Draft'))))),
      a || isNew ? h('div', { cls: 'head' }, h('form', { cls: 'card', onsubmit: guard(problem, async () => {
        const saved = await api('articles', { slug: a?.slug, title: title.value, body: body.value, draft: !live_.checked });
        if (isNew) location.hash = `#/articles/${saved.slug}`; else done.textContent = live_.checked ? 'Saved. Customers and the AI agent see this version.' : 'Saved as a draft. Only the team sees it.';
      }) }, h('label', {}, 'Title', title), h('label', {}, 'Text', body), h('p', { cls: 'small muted' }, 'Use **bold**, "1." for steps and "-" for lists.'), h('label', { cls: 'tick' }, live_, h('span', {}, 'Published')), h('div', { cls: 'row' }, h('button', {}, 'Save'), done), problem), h('h2', {}, 'Preview'), preview)
        : h('p', { cls: 'muted' }, 'Choose an article to edit it, or write a new one.')));
}

export async function reportsPage({ state, live }) {
  const r = await api('report');
  if (!live()) return;
  const time = (m) => m == null ? 'No replies yet' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
  const [topics, teams, late, onTime] = r.queries.map(rowsOf);
  const most = (list, key) => Math.max(1, ...list.map((x) => x[key]));
  show(head('Reports', 'BillHazel\'s sample tickets. The figures change as you work in the inbox.'),
    h('dl', { cls: 'facts' }, fact('Needs reply', r.open, `${r.waiting} waiting for the customer, ${r.solved} solved`), fact('Late', r.overdue, 'past the deadline without a first reply', r.overdue > 0), fact('Escalated', `${r.escalated} of ${r.total}`, 'sent to another team'),
      fact('First reply on time', `${r.onTime} of ${r.replied}`, 'replied before the deadline'), fact('Typical first reply', time(r.medianMinutes), 'median, counting nights and weekends')),
    chart('Late tickets', 'Past the deadline without a first reply. Answer these first.', r.queries[2], late.length ? h('ul', { cls: 'changes' }, late.map((t) => h('li', {}, h('span', { cls: 'tag fail' }, `Due ${when(t.reply_due)}`), h('a', { href: `#/inbox/${t.ticket_id}` }, t.subject), h('span', { cls: 'small muted' }, `#${t.ticket_id}, ${t.team}`)))) : h('p', { cls: 'muted' }, 'No late tickets.')),
    h('div', { cls: 'pair' },
      chart('What customers ask about', 'All tickets, by topic.', r.queries[0], bars(topics.map((t) => [state.desk.topics[t.topic], t.tickets, most(topics, 'tickets')]))),
      chart('Open work by team', 'Tickets that need an answer from the team.', r.queries[1], bars(teams.map((t) => [t.team, t.open, most(teams, 'open')])))),
    chart('First replies on time, by priority', 'Tickets that already have a first reply.', r.queries[3], onTime.length ? bars(onTime.map((p) => [`${cap(p.priority)}, average ${time(p.average_minutes)}`, p.on_time, p.replied, `${p.on_time} of ${p.replied}`])) : h('p', { cls: 'muted' }, 'No replies yet.')),
    h('section', { cls: 'card' }, h('h2', {}, 'AI agent'), r.chats.total ? h('p', {}, h('strong', {}, `${r.chats.tickets} of ${r.chats.total}`), ' conversations became tickets. The rest ended without one, which doesn\'t prove they were solved.') : h('p', { cls: 'muted' }, 'No AI conversations yet.')));
}
