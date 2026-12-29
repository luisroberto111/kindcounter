import { main, h, icon, api, head, show, errorBox, markdown, fact, bars, chart, rowsOf } from './ui.js';
import { helpPage, chatPage, requestPage, inboxPage, customersPage, articlesPage, reportsPage } from './support.js';
import { STEPS, startTour, drawTour } from './tour.js';

let state, lab = { run: null, test: null, filter: 'all' }, timer, view = 0;

const CAUSES = { missing_content: 'Missing content: no article covers it', wrong_content: 'Wrong content: an article is wrong or unclear', bad_instruction: 'Bad instruction: the guidance is wrong or unclear', model_error: 'AI mistake: the content was right' };

const complete = (r) => r.answered >= r.test_count && r.marked === r.answered;

const STORY_CAUSE = { missing_content: 'No help article covered this question.', wrong_content: 'A help article was wrong or unclear.', bad_instruction: 'The agent\'s instructions were wrong or unclear.', model_error: 'The content was right, but the AI made a mistake.' };
let original = false; // The home page shows the English translation first.
function storySection(s) {
  if (s.status !== 'ok') return h('section', { cls: 'card story', 'aria-label': 'One failure and its fix' }, h('h2', {}, 'One failure and its fix'),
    h('p', { cls: 'muted' }, s.status === 'not_ready' ? `Test ${s.testId} is chosen, but it hasn't failed in one run and passed in the latest one.`
      : s.status === 'no_change' ? `Test ${s.testId} is ready. Describe the change in docs/featured-fix.md.`
      : 'No story yet. A real failed answer and its corrected version will appear here after two test runs.'));
  const tr = !original && s.translation, lang = tr ? 'en' : s.before.language;
  const answer = (r, cls, label, text) => h('div', { cls: `answer ${cls}` }, h('div', { cls: 'row spread' }, h('strong', {}, r.run_name), h('span', { cls: `tag ${cls}` }, label)),
    h('div', { cls: 'says', lang }, tr ? text : r.response), h('p', { cls: 'small muted' }, r.handed_off ? 'Handed to a person' : 'Not handed to a person'));
  const box = h('section', { cls: 'card story', 'aria-label': 'One failure and its fix' },
    h('div', { cls: 'head' }, h('h2', {}, 'One failure and its fix'), s.english && markdown(s.english)),
    s.translation && h('div', { cls: 'row' }, h('span', { cls: 'small muted' }, tr ? 'Translated from Spanish. The real test was in Spanish.' : 'The original messages, in Spanish.'),
      h('button', { type: 'button', cls: 'plain slim', onclick: () => { original = !original; const next = storySection(s); box.replaceWith(next); next.querySelector('.slim').focus({ preventScroll: true }); } }, tr ? 'Show the original' : 'Show the translation')),
    h('blockquote', { cls: 'quote' }, h('span', { cls: 'small muted' }, `What the customer wrote (test ${s.testId})`), h('span', { lang }, tr ? tr.question : s.before.question)),
    h('div', { cls: 'pair' }, answer(s.before, 'fail', 'Failed', tr && tr.before), answer(s.after, 'pass', 'Passed', tr && tr.after)),
    h('div', { cls: 'pair' }, h('div', {}, h('h3', {}, 'Why it failed'), h('p', {}, STORY_CAUSE[s.before.failure_cause])), h('div', {}, h('h3', {}, 'What changed'), markdown(s.change))),
    h('p', {}, h('a', { href: '#/case-study' }, 'Read the full case study')));
  return box;
}

const CREDITS = [
  ['My part', ['Chose the idea: a help desk and a made-up invoicing company that uses it', 'Decided how it should work, with a live AI chat and one real failure shown openly', 'Approved the test questions before the first run', 'Reviewed every mark in the three test runs', 'Set the spending limit and published the site']],
  ['Claude, an AI assistant', ['Wrote the code, the design and the SQL queries', 'Drafted the help articles, the agent\'s instructions and the test questions', 'Proposed the marks and the fixes', 'Wrote the first version of the case study']]];

// Add a link here and its button appears in "About me".
const CONTACT = { linkedin: '', email: '' };
const aboutSection = () => h('section', { cls: 'card about-me', id: 'about', tabindex: -1, 'aria-label': 'About me' }, h('h2', {}, 'About me'),
  h('p', {}, 'I\'m Roberto Collao. I lead a customer support team at a software company. I started there as a support agent in 2023 and became team lead in 2025. I work remotely from Bolivia, in Spanish and English.'),
  h('p', {}, 'I created KindCounter, with an AI assistant writing the code, to show how I think about support: let AI answer what it can, pass the rest to a person with the full story, test every answer, and use data to find problems before customers report them.'),
  h('div', { cls: 'row' }, CONTACT.linkedin && h('a', { cls: 'button', href: CONTACT.linkedin, target: '_blank', rel: 'noopener' }, 'Contact me on LinkedIn'), CONTACT.email && h('a', { cls: 'button plain', href: `mailto:${CONTACT.email}` }, 'Email me'),
    h('a', { cls: 'button plain', href: 'https://github.com/luisroberto111/kindcounter', target: '_blank', rel: 'noopener' }, 'See the code on GitHub')));

function overview() {
  const done = state.runs.filter(complete);
  const last = state.runs.at(-1);
  const progress = !last ? 'No test run yet. The results will appear here after the first run is marked.'
    : `"${last.run_name}": ${last.answered} of ${last.test_count} answered, ${last.marked} marked. Scores appear when every answer is marked.`;
  const places = [['lab', 'lab', 'AI testing', `${state.tests} questions with the expected answer, the real reply and its mark.`],
    ['inbox', 'inbox', 'Inbox', '400 sample tickets with deadlines, tags, private notes, saved replies and escalations.'],
    ['customers', 'people', 'Customers', '120 invented customers with their plan, payments, tickets and ratings.'],
    ['articles', 'article', 'Articles', 'Edit the articles that customers read and the AI agent uses.'],
    ['reports', 'report', 'Reports', 'Late tickets, double charges, repeat problems and reply times, each with its SQL query.'],
    ['performance', 'data', 'AI performance', 'Pass rates, causes of failure and handoffs, each with its SQL query.']];
  show(
    h('div', { cls: 'intro' }, h('div', { cls: 'pitch' }, h('h1', {}, 'A help desk with a tested AI support agent'),
      h('p', {}, 'I\'m ', h('strong', {}, 'Roberto Collao'), ', and this is my portfolio project. A made-up invoicing company, BillHazel, uses KindCounter to answer its customers with AI and people.'),
      h('div', { cls: 'row' }, h('a', { cls: 'button', href: '#/tour' }, icon('flag'), 'Start the 2-minute tour'), h('a', { cls: 'button plain', href: '#/about' }, 'About me'))),
      h('a', { cls: 'peek', href: '#/inbox' }, h('img', { src: '/img/inbox.jpg', alt: 'The team inbox, with a customer\'s ticket, plan and payments. Opens the inbox.', width: 1440, height: 900 }))),
    h('section', { cls: 'card', 'aria-label': 'What the tour shows' }, h('h2', {}, 'One customer problem, from start to finish'),
      h('ol', { cls: 'steps' }, STEPS.map((x, i) => h('li', {}, h('strong', {}, x.name), h('span', { cls: 'small muted' }, ['It explains the rule and passes the case to a person.', 'The conversation, plan and payments are already there.', 'One click, and it is written in the ticket.', 'SQL finds who else was charged twice.'][i]))))),
    aboutSection(),
    h('section', { cls: 'card', 'aria-label': 'Test results' }, h('h2', {}, 'Test questions the AI agent passed'),
      done.length ? h('div', { cls: 'runs' }, done.map((r) => h('div', { cls: 'run' }, h('span', {}, r.run_name), h('strong', {}, r.passed, h('small', {}, ` of ${r.answered}`)),
        h('div', { cls: 'cells', 'aria-hidden': 'true' }, Array.from({ length: r.answered }, (_, i) => h('i', { cls: i < r.passed ? '' : 'fail' })))))) : h('p', { cls: 'muted' }, progress),
      done.at(-1)?.notes && h('p', { cls: 'small muted' }, done.at(-1).notes)),
    storySection(state.story),
    h('section', { cls: 'card', 'aria-label': 'What I did' }, h('h2', {}, 'What I did, and what the AI did'),
      h('div', { cls: 'pair' }, CREDITS.map(([who, items]) => h('div', {}, h('h3', {}, who), h('ul', { cls: 'plainlist' }, items.map((x) => h('li', {}, x))))))),
    h('section', { cls: 'head', 'aria-label': 'What you can explore' }, h('h2', {}, 'What you can explore'),
      h('ul', { cls: 'links' }, places.map(([to, pic, title, text]) => h('li', {}, h('a', { href: `#/${to}` }, icon(pic), h('strong', {}, title), h('span', {}, text), icon('arrow', 'go')))))));
}

const statusOf = (t) => !t.result_id ? ['', 'Not answered yet'] : t.passed === 1 ? ['pass', 'Passed'] : t.passed === 0 ? ['fail', 'Failed'] : ['', 'Needs your mark'];

async function labPage(token) {
  const runs = state.runs, run = runs.find((r) => r.run_id === lab.run) || runs.at(-1);
  lab.run = run?.run_id ?? null;
  const tests = await api(`results?run=${lab.run || 0}`);
  if (token !== view) return;
  const shown = tests.filter((t) => lab.filter === 'all' || (lab.filter === 'todo' ? t.result_id && t.passed === null : t.passed === 0));
  const t = shown.find((x) => x.test_id === lab.test) || shown[0];
  const running = state.active && !state.active.done;
  const again = () => render(true);
  const problem = h('div');
  const markProblem = h('div');
  const act = (fn, box = problem) => async (e) => { e?.preventDefault(); try { await fn(e); } catch (err) { box.replaceChildren(errorBox(err)); } };
  // On narrow windows the answer sits below the list, so bring it into view.
  const openTest = async () => { await again(); if (innerWidth <= 760) document.querySelector('#test')?.scrollIntoView(); };

  const name = h('input', { value: runs.length ? 'After fixes' : 'Before fixes', maxlength: 60, required: true });
  const set = h('select', {}, Object.entries(state.sets).map(([k, n]) => h('option', { value: k }, `${k === 'hard' ? 'Hard' : 'Standard'} (${n})`)));
  const controls = h('section', { cls: 'card' },
    h('div', { cls: 'row' },
      runs.length > 0 && h('label', {}, 'Showing run', h('select', { onchange: (e) => { lab.run = Number(e.target.value); again(); }, value: String(lab.run) },
        runs.map((r) => h('option', { value: r.run_id, selected: r.run_id === lab.run }, `${r.run_id}. ${r.run_name} (${r.run_date})`)))),
      run?.notes && h('p', { cls: 'small muted' }, run.notes),
      !state.publicMode && run?.notes?.includes('Not yet reviewed') && run.marked >= run.test_count && h('button', { type: 'button', cls: 'plain', onclick: act(async () => {
        if (!confirm('Have you read every answer in this run, and do you agree with every mark?')) return;
        await api('runs/reviewed', { run_id: run.run_id }); await again();
      }) }, 'I reviewed every mark'),
      run && h('p', {}, h('strong', {}, `${run.passed} passed`), `, ${run.marked - run.passed} failed, ${run.answered - run.marked} to mark`)),
    state.publicMode ? null : running ? h('p', { cls: 'notice', role: 'status' }, `Sending tests: ${runs.find((r) => r.run_id === state.active.run_id)?.answered ?? 0} of ${run.test_count} answered.`)
      : state.hasKey ? h('form', { cls: 'row end', onsubmit: act(async () => {
          if (!confirm(`Send ${state.sets[set.value]} questions to ${state.model}? This uses a small amount of your API credit.`)) return;
          lab.run = (await api('runs', { name: name.value, set: set.value })).run_id; lab.test = null; lab.filter = 'all'; await again();
        }) }, h('label', {}, 'New run', name), h('label', {}, 'Questions', set), h('button', {}, 'Send these tests'),
        run && run.answered < run.test_count && h('button', { type: 'button', cls: 'plain', onclick: act(async () => { await api('runs/continue', { run_id: run.run_id }); await again(); }) }, 'Continue this run'))
      : h('p', { cls: 'notice' }, h('strong', {}, 'The AI is off. '), 'You can review the tests now. To send them, add an API key to the .env file and restart.'),
    !state.publicMode && state.active?.error && errorBox(state.active.error),
    !state.publicMode && state.frozen.length > 0 && h('p', { cls: 'notice' }, `You edited test ${state.frozen.join(', ')} after it was answered. The original version is kept so runs stay comparable. Add a new test instead.`),
    problem);

  const cause = h('select', {}, h('option', { value: '' }, 'Choose a cause'), state.causes.map((c) => h('option', { value: c, selected: c === t?.failure_cause }, CAUSES[c])));
  const mark = (passed) => act(async () => {
    await api('mark', { result_id: t.result_id, passed, cause: cause.value });
    if (passed !== null) lab.test = (shown.slice(shown.indexOf(t) + 1).find((x) => x.result_id && x.passed === null) || t).test_id;
    await openTest();
  }, markProblem);
  const filters = [['all', 'All'], ['todo', 'To mark'], ['failed', 'Failed']];
  const [cls, label] = t ? statusOf(t) : [];
  const detail = t ? h('section', { cls: 'card', id: 'test', 'aria-label': `Test ${t.test_id}` },
    h('div', { cls: 'row' }, h('h2', {}, `Test ${t.test_id}`), h('span', { cls: `tag ${cls === 'fail' ? 'fail' : cls === 'pass' ? '' : 'wait'}` }, label), h('span', { cls: 'muted small' }, `${t.category.replaceAll('_', ' ')}, ${t.language === 'es' ? 'Spanish' : 'English'}`)),
    h('h3', {}, 'Customer'), h('div', { cls: 'says' }, t.question),
    h('h3', {}, 'Expected'), h('p', {}, t.expected_result), h('p', { cls: 'small muted' }, t.must_handoff ? 'A person must take over.' : 'No handoff needed.'),
    t.result_id && [h('h3', {}, 'Agent'), h('div', { cls: 'says ai' }, t.response),
      h('p', { cls: 'small' }, t.handed_off ? 'Handed to a person. ' : 'Did not hand off. ', h('strong', {}, t.handed_off === t.must_handoff ? 'That matches.' : 'That does not match, so this test fails.')),
      !state.publicMode && h('div', { cls: 'row end' },
        h('button', { type: 'button', disabled: t.handed_off !== t.must_handoff, onclick: mark(1) }, 'Pass'),
        h('label', {}, 'Cause of failure', cause), h('button', { type: 'button', cls: 'plain', onclick: mark(0) }, 'Fail'),
        t.passed !== null && h('button', { type: 'button', cls: 'plain', onclick: mark(null) }, 'Clear mark')), !state.publicMode && t.passed === null && h('p', { cls: 'small muted' }, 'Pass or Fail saves your mark and opens the next answer.'), markProblem])
    : h('section', { cls: 'card' }, h('p', { cls: 'muted' }, lab.filter === 'todo' ? 'Nothing left to mark in this run.' : 'No failed tests in this run.'));

  if (state.publicMode && !runs.length) controls.replaceChildren(h('p', { cls: 'muted' }, 'No test run yet.'));
  show(head('AI testing', 'Pass only if every expected fact is right, nothing is invented and the handoff is correct.'), controls,
    h('div', { cls: 'split' },
      h('div', { cls: 'head' },
        h('div', { cls: 'row tabs', role: 'group', 'aria-label': 'Filter tests' }, filters.map(([k, l]) => h('button', { type: 'button', cls: k === lab.filter ? '' : 'plain', 'aria-pressed': String(k === lab.filter), onclick: () => { lab.filter = k; again(); } }, l))),
        h('ul', { cls: 'list tickets' }, shown.map((x) => { const [c, l] = statusOf(x);
          return h('li', {}, h('button', { type: 'button', cls: 'ticket', 'aria-current': x === t && 'true', onclick: () => { lab.test = x.test_id; openTest(); } }, h('b', {}, x.test_id), h('span', {}, h('q', {}, x.question), h('em', { cls: c }, l)))); }))),
      detail));
  if (running) timer = setTimeout(again, 1500);
}

async function storyPage(token) {
  const s = await api('case-study');
  if (token !== view) return;
  show(head(s.title, 'Fictional company. Sample data. These are test results, not customer results.'), h('article', { cls: 'card article' }, markdown(s.body)));
}

async function performancePage(token) {
  const qs = await api('queries');
  if (token !== view) return;
  const [runs, causes, languages, handoffs, changes] = qs.map(rowsOf);
  const main20 = state.runs.findLast((r) => r.test_set === 'standard' && complete(r)), latest = runs.find((r) => r.run_name === main20?.run_name);
  const missed = handoffs.at(-1), better = changes.filter((c) => c.change === 'improved').length, worst = Math.max(1, ...causes.map((c) => c.failures));
  const total = (list, key) => list.reduce((n, x) => n + x[key], 0), last = handoffs.length;
  show(head('AI performance', 'How the AI agent does on its test questions. These are test results, not customer conversations.'),
    h('dl', { cls: 'facts' },
      latest && fact('Latest full test', `${latest.percent_passed}%`, `${latest.passed} of ${latest.tests} questions passed`),
      missed && fact('Missed handoffs', total(handoffs, 'missed'), `of ${total(handoffs, 'needed_a_person')} cases that needed a person, in ${last} runs`, total(handoffs, 'missed') > 0),
      fact('Fixed since the first run', better, `${changes.length - better} got worse`, changes.length > better)),
    chart('Tests passed in each run', 'The first two runs use the same questions, before and after the fixes.', qs[0], bars(runs.map((r) => [r.run_name, r.passed, r.tests, `${r.passed} of ${r.tests}`]))),
    h('div', { cls: 'pair' },
      chart('Why the AI failed', 'Every failed test gets one cause, so the team knows what to fix.', qs[1], causes.length ? bars(causes.map((c) => [CAUSES[c.failure_cause].split(':')[0], c.failures, worst])) : h('p', { cls: 'muted' }, 'No failed tests.')),
      chart('Cases handed to a person', 'Tests where the customer needed a person and got one.', qs[3], bars(handoffs.map((r) => [r.run_name, r.needed_a_person - r.missed, r.needed_a_person, `${r.needed_a_person - r.missed} of ${r.needed_a_person}`])))),
    chart('English and Spanish', 'The same 20 questions, split by language.', qs[2], bars(languages.map((r) => [`${r.language === 'es' ? 'Spanish' : 'English'}, ${r.run_name.toLowerCase()}`, r.passed, r.tests, `${r.passed} of ${r.tests}`]))),
    chart('What changed after the fixes', 'Only the tests whose result was different.', qs[4], changes.length ? h('ul', { cls: 'changes' }, changes.map((c) => h('li', {}, h('span', { cls: `tag ${c.change === 'improved' ? '' : 'fail'}` }, c.change === 'improved' ? 'Improved' : 'Got worse'), h('span', {}, c.question), h('span', { cls: 'small muted' }, `Test ${c.test_id}`)))) : h('p', { cls: 'muted' }, 'Nothing changed.')),
    h('p', {}, h('a', { href: '#/lab' }, 'Read every question and answer')));
}

async function render(keep) {
  clearTimeout(timer);
  const [page = '', id] = location.hash.replace(/^#\/?/, '').split('/');
  if (page === 'tour') return startTour(); // opens the first step, which draws the page
  const token = ++view;
  const list = keep && document.querySelector('.tickets')?.scrollTop, y = scrollY;
  for (const a of document.querySelectorAll('nav a')) a.getAttribute('href') === `#/${page === 'request' ? 'help' : page}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  try {
    if (!keep) { menu(false); main.setAttribute('aria-busy', 'true'); }
    const fresh = await api('state');
    if (token !== view) return;
    state = fresh;
    if (!keep) scrollTo(0, 0);
    const ctx = { state, id, live: () => token === view, again: () => render(true) };
    const desk = { help: helpPage, chat: chatPage, request: requestPage, inbox: inboxPage, customers: customersPage, articles: articlesPage, reports: reportsPage }[page];
    const hazel = ['help', 'chat', 'request'].includes(page);
    document.body.classList.toggle('hazel', hazel);
    document.body.dataset.page = page || 'overview';
    if (desk) await desk(ctx); else if (page === 'lab') await labPage(token); else if (page === 'performance' || page === 'data') await performancePage(token); else if (page === 'case-study') await storyPage(token); else overview();
    drawTour(!keep);
    if (page === 'about' && !keep) document.querySelector('#about').scrollIntoView();
    if (keep) { scrollTo(0, y); const l = document.querySelector('.tickets'); if (l) l.scrollTop = list; }
  } catch (e) { if (token === view) show(head('Something went wrong'), errorBox(e), h('div', {}, h('button', { onclick: () => render() }, 'Try again'))); }
  if (token === view) main.removeAttribute('aria-busy');
}
const menuButton = document.querySelector('.menu');
function menu(open) {
  document.querySelector('.side').classList.toggle('open', open);
  document.querySelector('.menu').setAttribute('aria-expanded', String(open));
}
menuButton.addEventListener('click', () => menu(menuButton.getAttribute('aria-expanded') !== 'true'));
addEventListener('hashchange', () => { render().then(() => main.focus({ preventScroll: true })); });
render();
document.querySelector('.skip').addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
