// Protects the API credit when strangers use the public chat.
// Counts live in memory, so a restart resets them. The monthly spend limit in the Claude Console is the final stop.
export const RESERVE = 0.10; // US dollars held for each question until its real cost is known
export const PUBLIC_MAX_TOKENS = 3000;

// US dollars per million tokens. Check https://platform.claude.com/docs/en/about-claude/pricing if you change model.
const PRICES = { 'claude-opus-5-6': [4, 20], 'claude-sonnet-5-6': [2, 10], 'claude-haiku-5-5': [0.1, 0.5] };
export function costOf(model, u = {}) {
  const [input, output] = PRICES[model] || [5, 25];
  return ((u.input_tokens || 0) * input + (u.cache_creation_input_tokens || 0) * input * 1.25
    + (u.cache_read_input_tokens || 0) * input * 0.1 + (u.output_tokens || 0) * output) / 1e6;
}

export function createLimiter({ dailyUsd = 1, perVisitor = 15, maxAtOnce = 3, now = () => Date.now() } = {}) {
  let day, spent, busy = 0, visitors;
  const roll = () => {
    const today = new Date(now()).toISOString().slice(0, 10);
    if (today !== day) { day = today; spent = 0; visitors = new Map(); }
  };
  return {
    // Returns a reason to refuse, or null after reserving a place.
    begin(visitor) {
      roll();
      if ((visitors.get(visitor) || 0) >= perVisitor) return 'visitor';
      if (spent + (busy + 1) * RESERVE > dailyUsd + 1e-9) return busy ? 'busy' : 'budget';
      if (busy >= maxAtOnce) return 'busy';
      visitors.set(visitor, (visitors.get(visitor) || 0) + 1);
      busy++;
      return null;
    },
    end(cost) { roll(); busy--; spent += cost; },
    spent: () => { roll(); return spent; },
  };
}

// Conversations are kept on the server, so a visitor can't invent earlier replies from the agent.
export function createConversations({ maxQuestions = 10, maxOpen = 500, ttl = 3_600_000, now = () => Date.now() } = {}) {
  const all = new Map();
  return {
    get(id) {
      for (const [k, c] of all) if (now() - c.at > ttl) all.delete(k);
      const c = all.get(id);
      if (c) { c.at = now(); return c; }
      if (all.size >= maxOpen) all.delete(all.keys().next().value);
      const fresh = { id: crypto.randomUUID(), messages: [], at: now(), busy: false };
      all.set(fresh.id, fresh);
      return fresh;
    },
    find: (id) => all.get(id),
    isFull: (c) => c.messages.length >= maxQuestions * 2,
  };
}
