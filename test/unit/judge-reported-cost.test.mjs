/**
 * A routed request (openrouter/auto) is billed for whichever model answered,
 * so the judge must prefer the cost OpenRouter reports and record that model.
 */

import { test } from 'node:test';
import assert from 'node:assert';
import { VLLMJudge } from '#judge';

function judge() {
  return new VLLMJudge({ provider: 'openrouter', apiKey: 'test-key', cacheEnabled: false });
}

test('estimateCost prefers the cost OpenRouter reports', () => {
  const cost = judge().estimateCost({
    model: 'google/gemini-3.5-flash-lite',
    usage: { prompt_tokens: 1000, completion_tokens: 100, cost: 0.00055 },
  }, 'openrouter');
  assert.strictEqual(cost.totalCost, '0.000550');
  assert.strictEqual(cost.source, 'reported');
  assert.strictEqual(cost.inputTokens, 1000);
});

test('estimateCost falls back to configured pricing without a reported cost', () => {
  const j = judge();
  const cost = j.estimateCost({ usage: { prompt_tokens: 1_000_000, completion_tokens: 0 } }, 'openrouter');
  assert.strictEqual(cost.source, undefined);
  assert.strictEqual(Number(cost.totalCost), j.providerConfig.pricing.input);
});

test('the OpenRouter default routes rather than naming a delisted model', () => {
  assert.strictEqual(judge().providerConfig.model, 'openrouter/auto');
});
