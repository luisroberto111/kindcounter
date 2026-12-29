// Reads the project's own files: help articles, guidance and tests.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const ROOT = path.resolve(import.meta.dirname, '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const noComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '');

// Each demo company has its own folder with rules, articles, guidance and tests.
const COMPANY = path.join('companies', 'billhazel');
const ARTICLES = path.join(ROOT, COMPANY, 'articles');
const LABEL = '> Fictional company. Sample data.';

// A file that starts with <!-- draft --> is visible to the support team only.
export function loadArticles(withDrafts = false) {
  return fs.readdirSync(ARTICLES)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_')).sort()
    .map((f) => {
      const raw = read(COMPANY, 'articles', f), text = noComments(raw).trim();
      return {
        slug: f.replace(/^\d+-|\.md$/g, ''), draft: raw.startsWith('<!-- draft -->'),
        title: (text.match(/^# (.+)$/m) || [])[1] || f,
        body: text.replace(/^# .+$/m, '').replace(/^> Fictional company.*$/m, '').trim(),
      };
    }).filter((a) => withDrafts || !a.draft);
}

const slugOf = (title) => title.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');

// Checks an edited article and puts it in the list. Returns the article.
export function putArticle(list, { slug, title, body, draft }) {
  const fail = (m) => { throw new RangeError(m); };
  if (typeof title !== 'string' || !title.trim() || title.length > 120 || /[\r\n]/.test(title)) fail('Write a title of up to 120 characters.');
  if (typeof body !== 'string' || !body.trim() || body.length > 3000) fail('Write an article of up to 3,000 characters.');
  const next = { title: title.trim(), body: noComments(body).replace(/\r\n/g, '\n').trim(), draft: Boolean(draft) };
  if (slug) {
    const old = list.find((a) => a.slug === slug) || fail('That article does not exist.');
    return Object.assign(old, next);
  }
  if (list.length >= 14) fail('This demo holds up to 14 articles.');
  const id = slugOf(title) || fail('Use letters or numbers in the title.');
  if (list.some((a) => a.slug === id)) fail('An article with that title already exists.');
  list.push({ slug: id, ...next });
  return list.at(-1);
}

export function writeArticle(a) {
  const files = fs.readdirSync(ARTICLES).filter((f) => /^\d+-.+\.md$/.test(f));
  const file = files.find((f) => f.replace(/^\d+-|\.md$/g, '') === a.slug)
    || `${String(Math.max(0, ...files.map((f) => parseInt(f, 10))) + 1).padStart(2, '0')}-${a.slug}.md`;
  fs.writeFileSync(path.join(ARTICLES, file), `${a.draft ? '<!-- draft -->\n' : ''}# ${a.title}\n\n${LABEL}\n\n${a.body}\n`);
}

// The change log is for people, so the agent never sees it.
export const loadGuidance = () => noComments(read(COMPANY, 'guidance.md')).split(/^## Change log/m)[0].trim();

// A short code that changes whenever an article or the guidance changes.
export function contentVersion() {
  return crypto.createHash('sha256').update(JSON.stringify([loadArticles(), loadGuidance()])).digest('hex').slice(0, 8);
}

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (quoted) throw new Error('test-questions.csv has a quotation mark that is never closed.');
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  return body.map((r, i) => {
    if (r.length !== head.length) throw new Error(`test-questions.csv: row ${i + 2} has ${r.length} columns instead of ${head.length}. Put text with commas inside quotation marks.`);
    return Object.fromEntries(head.map((h, j) => [h.trim(), r[j].trim()]));
  });
}

export const loadTests = () => parseCsv(read(COMPANY, 'test-questions.csv'));

// The failure chosen for the home page: a test number and a sentence or two about the change.
export function parseFeatured(text) {
  const part = (name) => (noComments(text).split(new RegExp(`^## ${name}[ \\t]*$`, 'm'))[1] || '').split(/^## /m)[0].trim();
  const translation = { question: part('Question in English'), before: part('Failed answer in English'), after: part('Passed answer in English') };
  return { testId: Number(part('Test number').match(/\d+/)?.[0]) || null, change: part('What changed'), english: part('In English'), translation: Object.values(translation).every(Boolean) ? translation : null };
}
export const loadFeatured = () => parseFeatured(read('docs', 'featured-fix.md'));

export function loadCaseStudy() {
  const text = read('docs', 'case-study.md');
  return { title: text.match(/^# (.+)$/m)[1], body: text.replace(/^# .+$/m, '').replace(/^> .+$/m, '').trim() };
}

// Splits a file of queries into numbered blocks: "-- 1. Title" followed by the query.
export function loadQueries(file = 'project-queries.sql') {
  return read('sql', file).split(/^(?=-- \d+\. )/m).slice(1).map((block) => {
    const [first, ...rest] = block.split('\n');
    return { title: first.replace(/^-- /, '').trim(), sql: rest.join('\n').trim() };
  });
}
