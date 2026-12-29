// Shared helpers for every page.
export const main = document.querySelector('#main');

// Builds page elements. Text is always added as text, never as HTML.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return el;
}
// One icon from icons.svg.
export function icon(name, cls = '') {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
  svg.setAttribute('class', `icon ${cls}`); svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `/icons.svg#${name}`); svg.append(use);
  return svg;
}
export async function api(path, data) {
  let res;
  try {
    res = await fetch('/api/' + path, data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  } catch { throw new Error('KindCounter is not running. Start it again with "npm start".'); }
  const out = await res.json();
  if (!res.ok) throw new Error(out.error);
  return out;
}
export const head = (title, text) => h('div', { cls: 'head' }, h('h1', {}, title), text && h('p', {}, text));
export const show = (...kids) => {
  main.replaceChildren(...kids.flat().filter(Boolean));
  document.title = location.hash.length > 2 ? `${main.querySelector('h1')?.textContent} | KindCounter` : 'KindCounter';
};
export const errorBox = (e) => h('p', { cls: 'error', role: 'alert' }, e.message || e);

// A small Markdown reader for our own articles: headings, lists, tables and bold.
const inline = (s) => s.split(/(\*\*.+?\*\*)/).map((x) => x.startsWith('**') && x.length > 4 ? h('strong', {}, x.slice(2, -2)) : x);
// Only our own pictures. The longer path also works when the file is read on GitHub.
const IMAGE = /^!\[(.*?)\]\((?:\.\.\/app\/public)?(\/img\/[\w-]+\.jpg)\)$/;
export function markdown(text) {
  const out = [], lines = text.split('\n');
  for (let i = 0; i < lines.length;) {
    const take = (re) => { const got = []; while (i < lines.length && re.test(lines[i])) got.push(lines[i++]); return got; };
    if (!lines[i].trim()) i++;
    else if (/^## /.test(lines[i])) out.push(h('h2', {}, lines[i++].slice(3)));
    else if (/^- /.test(lines[i])) out.push(h('ul', {}, take(/^- /).map((l) => h('li', {}, inline(l.slice(2))))));
    else if (/^\d+\. /.test(lines[i])) out.push(h('ol', {}, take(/^\d+\. /).map((l) => h('li', {}, inline(l.replace(/^\d+\. /, ''))))));
    else if (/^\|/.test(lines[i])) {
      const [top, , ...rest] = take(/^\|/).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
      out.push(table(top, rest));
    } else if (IMAGE.test(lines[i])) { const [, alt, src] = lines[i++].match(IMAGE); out.push(h('img', { cls: 'shot', src, alt, loading: 'lazy' })); }
    else out.push(h('p', {}, inline(take(/^(?!## |- |\d+\. |\||!\[)\s*\S/).join(' '))));
  }
  return out;
}
export const table = (cols, rows) => h('div', { cls: 'scroll', tabindex: 0 }, h('table', {},
  h('thead', {}, h('tr', {}, cols.map((c) => h('th', { scope: 'col' }, inline(String(c)))))),
  h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c instanceof Node ? c : c == null ? 'NULL' : inline(String(c)))))))));

// Report parts. Each chart keeps the query that produced it one click away.
export const fact = (label, value, text, alert) => h('div', { cls: `card fact ${alert ? 'alert' : ''}` }, h('dt', {}, label), h('dd', {}, h('strong', {}, value), h('span', { cls: 'small muted' }, text)));
export const rowsOf = (q) => q.rows?.map((r) => Object.fromEntries(q.columns.map((c, i) => [c, r[i]]))) ?? [];
// bars: [label, part, whole, text]
export const bars = (list) => h('div', { cls: 'scores' }, list.map(([label, part, whole, text]) => {
  const fill = h('i'); fill.style.width = `${whole ? (100 * part) / whole : 0}%`;
  return h('div', { cls: 'score' }, h('span', {}, label), h('div', { cls: 'bar' }, fill), h('strong', {}, text ?? part));
}));
export const chart = (title, text, q, body) => h('section', { cls: 'card chart' }, h('div', { cls: 'head' }, h('h2', {}, title), text && h('p', { cls: 'small' }, text)),
  q.status === 'ok' ? body : errorBox(q.error || 'This query is empty.'),
  h('details', { cls: 'sql' }, h('summary', {}, 'View SQL'), h('pre', { tabindex: 0 }, q.sql), q.rows?.length ? table(q.columns, q.rows) : h('p', { cls: 'small muted' }, 'No rows match right now.')));
// columns: [label, value, text] for each week
export const columns = (list) => { const top = Math.max(1, ...list.map((x) => x[1])); return h('div', { cls: 'scroll', tabindex: 0 }, h('div', { cls: 'columns' }, list.map(([label, value, text]) => {
  const fill = h('i'); fill.style.height = `${(130 * value) / top}px`;
  return h('div', {}, h('strong', {}, text ?? value), fill, h('span', { cls: 'small muted' }, label));
}))); };
