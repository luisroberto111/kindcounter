// The guided tour: four steps that follow one double charge through the whole product.
import { h, api } from './ui.js';
import { chatTicket, newChat } from './support.js';

const bar = document.querySelector('#tour');
const KEY = 'kc-tour';
let tour = null; // { at, id, own }
try { tour = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* the tour still works without storage */ }
const keep = () => { try { tour ? sessionStorage.setItem(KEY, JSON.stringify(tour)) : sessionStorage.removeItem(KEY); } catch { /* same */ } };
const twice = () => [...document.querySelectorAll('.chart')].find((c) => c.querySelector('h2').textContent === 'Customers charged twice');

export const STEPS = [
  { name: 'Ask the AI agent', text: () => 'You are Ana, a customer who was charged twice. Click the highlighted question and wait for the answer. The AI explains the rule, then passes the case to a person, because only people approve refunds.', href: () => '#/chat', spot: () => document.querySelector('.starters button') },
  { name: 'Read the ticket', text: () => tour.own ? 'Now you work on the support team. The AI created this ticket with the conversation inside, so Ana doesn\'t have to repeat anything. Her plan and payments are next to it.' : 'Now you work on the support team. This is a ticket from Grace, who has the same problem. Her plan and payments are next to it.', href: () => `#/inbox/${tour.id}`, spot: () => document.querySelector('.detail > header') },
  { name: 'Refund the second charge', text: () => 'One payment is marked Duplicate. Click Refund next to it. It is sample data, so no money moves.', href: () => `#/inbox/${tour.id}`, spot: () => document.querySelector('.person .mini button') || document.querySelector('.person .mini') },
  { name: 'Find the other customers', text: () => 'Other customers were charged twice, and most haven\'t written yet. A SQL query found them, so the team can fix it before they complain. Click View SQL to see how.', href: () => '#/reports', spot: twice },
];

// Uses the visitor's own ticket. If they skipped the question, Grace's ticket tells the same story.
async function pickTicket() {
  if (chatTicket) try { await api(`ticket?id=${chatTicket}`); return { id: chatTicket, own: true }; } catch { /* the sample data was reset */ }
  const { rows } = await api('tickets?view=all&q=' + encodeURIComponent('grace charged twice'));
  return { id: rows[0].ticket_id, own: false };
}
async function go(at) {
  if (at === 1 && tour.at === 0) Object.assign(tour, await pickTicket());
  tour.at = at; keep();
  if (location.hash === STEPS[at].href()) drawTour(true); else location.hash = STEPS[at].href();
}
function end(to) { tour = null; keep(); drawTour(); if (to) location.hash = to; }

export function startTour() { newChat(); tour = { at: 0 }; keep(); location.replace(STEPS[0].href()); }
export function drawTour(moved) {
  document.querySelector('.spot')?.classList.remove('spot');
  bar.hidden = !tour;
  if (!tour) return bar.replaceChildren();
  const step = STEPS[tour.at], here = location.hash === step.href(), last = tour.at === STEPS.length - 1;
  bar.replaceChildren(h('div', { cls: 'tour-in' },
    h('div', { cls: 'tour-text', role: 'status' }, h('strong', {}, h('span', {}, `Step ${tour.at + 1} of ${STEPS.length}`), step.name), h('p', {}, step.text())),
    h('div', { cls: 'row' },
      tour.at > 0 && h('button', { type: 'button', cls: 'plain slim', onclick: () => go(tour.at - 1) }, 'Back'),
      here ? h('button', { type: 'button', cls: 'slim', onclick: () => (last ? end('#/about') : go(tour.at + 1)) }, last ? 'Finish' : 'Next step') : h('button', { type: 'button', cls: 'slim', onclick: () => go(tour.at) }, 'Return to this step'),
      h('button', { type: 'button', cls: 'plain slim', onclick: () => end() }, 'End tour'))));
  const spot = here && step.spot();
  if (!spot) return;
  spot.classList.add('spot');
  if (moved) spot.scrollIntoView({ block: tour.at === 3 ? 'start' : 'center' });
}
