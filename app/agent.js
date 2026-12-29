// Sends a conversation to Claude with the guidance and the help articles, and returns a structured answer.
import Anthropic from '@anthropic-ai/sdk';
import fs from 'node:fs';
import path from 'node:path';
import { betaJSONSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { loadArticles, loadGuidance } from './content.js';
import { costOf } from './limits.js';
import { TOPICS } from './tickets.js';

export const MODEL = process.env.KC_MODEL || 'claude-opus-5-6';
if (!process.env.ANTHROPIC_API_KEY) delete process.env.ANTHROPIC_API_KEY; // an empty line in .env means "no key"
// Ready with an API key, or after signing in with "ant auth login". Only checks that the sign-in file exists.
export const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY)
  || Boolean(process.env.APPDATA && fs.existsSync(path.join(process.env.APPDATA, 'Anthropic', 'credentials', 'default.json')));
let client;

export async function askAgent(messages, { maxTokens = 16000, articles = loadArticles() } = {}) {
  client ??= new Anthropic();
  const system = `${loadGuidance()}\n\n# Help articles\n\n${articles.map((a) => `<article id="${a.slug}">\n# ${a.title}\n${a.body}\n</article>`).join('\n\n')}`;
  const res = await client.beta.messages.parse({
    model: MODEL,
    // If the model's safety filter declines a question, another Claude model answers it.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    max_tokens: maxTokens,
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    messages,
    output_config: {
      effort: 'medium',
      format: betaJSONSchemaOutputFormat({
        type: 'object',
        properties: {
          reply: { type: 'string', description: 'The message the customer will read. Plain text.' },
          handoff: { type: 'boolean', description: 'True only if a person must take over now.' },
          topic: { type: 'string', enum: Object.keys(TOPICS), description: 'What the customer needs help with. Used to route the ticket.' },
          subject: { type: 'string', description: 'If handoff is true: a ticket title of up to 8 words, in the customer\'s language. Otherwise empty.' },
          summary: { type: 'string', description: 'If handoff is true: one or two sentences in English for the support team with the problem, what the customer already tried and what they want. Otherwise empty.' },
          articles_used: { type: 'array', items: { type: 'string', enum: articles.map((a) => a.slug) } },
        },
        required: ['reply', 'handoff', 'topic', 'subject', 'summary', 'articles_used'],
        additionalProperties: false,
      }),
    },
  });
  const out = res.parsed_output;
  const cost = costOf(res.model, res.usage);
  if (res.stop_reason !== 'end_turn' || typeof out?.reply !== 'string' || typeof out?.handoff !== 'boolean')
    throw Object.assign(new Error(`The AI didn't return a usable answer (${res.stop_reason}). Try again.`), { cost });
  return { cost, reply: out.reply, handoff: out.handoff, topic: Object.hasOwn(TOPICS, out.topic) ? out.topic : 'question', subject: String(out.subject || ''), summary: String(out.summary || ''), articles: Array.isArray(out.articles_used) ? out.articles_used : [],
    fallbackModel: (res.usage?.iterations ?? []).some((i) => i.type === 'fallback_message') ? res.model : null };
}

// What a failed request may have cost. Requests the API rejected are free; when unsure, assume the reserve.
export const failedCost = (e, reserve) => e.cost ?? (e instanceof Anthropic.APIError && e.status ? 0 : reserve);

export function explainError(e) {
  if (e instanceof Anthropic.AuthenticationError) return 'Error 401: the API key was not accepted. Check your key or sign in again, then restart.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'Error 403: this key is not allowed to use this model.';
  if (e instanceof Anthropic.RateLimitError) return 'Error 429: too many requests. Wait a minute and continue.';
  if (e instanceof Anthropic.APIConnectionError) return 'Could not reach the API. Check your internet connection.';
  if (e instanceof Anthropic.APIError) return `Error ${e.status}: ${e.error?.error?.message || e.message}`;
  return e.message;
}

const words = (s) => new Set(s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]{3,}/g)?.map((w) => w.replace(/s$/, '')) || []); // "refunds" and "refund" count as the same word
const SKIP = words('the and for you your our can how what why with not have has are was this that from they does did doesn don want get una los las que para por como con');

// Used only when there is no API key. This is a plain word search, not AI.
export function searchArticles(question, articles = loadArticles()) {
  const q = [...words(question)].filter((w) => !SKIP.has(w));
  return articles.map((a) => {
    const t = words(a.title), b = words(a.body);
    return { slug: a.slug, title: a.title, score: q.reduce((n, w) => n + (t.has(w) ? 3 : 0) + (b.has(w) ? 1 : 0), 0) };
  }).filter((a) => a.score > 1).sort((a, b) => b.score - a.score).slice(0, 3);
}
