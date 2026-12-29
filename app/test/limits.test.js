import test from 'node:test';
import assert from 'node:assert/strict';
import { createLimiter, createConversations, costOf } from '../limits.js';

test('cost uses real prices, and unknown models count as expensive', () => {
  assert.equal(costOf('claude-opus-5-6', { input_tokens: 1e6, output_tokens: 1e6 }), 24);
  assert.equal(costOf('other', { output_tokens: 1e6 }), 25);
});

test('the daily budget can never be passed, and resets the next day', () => {
  let t = Date.UTC(2026, 0, 1);
  const l = createLimiter({ dailyUsd: 1, perVisitor: 1000, now: () => t });
  let n = 0;
  while (!l.begin('a')) { l.end(0.1); n++; }
  assert.equal(n, 10);
  assert.ok(l.spent() <= 1 + 1e-9);
  assert.equal(l.begin('b'), 'budget');
  t += 86_400_000;
  assert.equal(l.begin('b'), null);
});

test('limits per visitor and at the same time', () => {
  const l = createLimiter({ dailyUsd: 10, perVisitor: 2, maxAtOnce: 2 });
  assert.equal(l.begin('a'), null);
  assert.equal(l.begin('a'), null);
  assert.equal(l.begin('b'), 'busy');
  l.end(0); l.end(0);
  assert.equal(l.begin('a'), 'visitor');
  assert.equal(l.begin('b'), null);
});

test('conversations expire, fill up and ignore invented ids', () => {
  let t = 0;
  const c = createConversations({ maxQuestions: 1, maxOpen: 2, ttl: 10, now: () => t });
  const a = c.get('invented');
  assert.notEqual(a.id, 'invented');
  a.messages.push({}, {});
  assert.ok(c.isFull(c.get(a.id)));
  t = 11;
  assert.notEqual(c.get(a.id).id, a.id);
});
