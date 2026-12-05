import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { VLLMJudge, validateScreenshot } from '#judge';
import { ConfigError } from '../../src/errors.js';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

function fixtureImage() {
  const dir = mkdtempSync(join(tmpdir(), 'ai-visual-missing-key-'));
  const path = join(dir, 'pixel.png');
  writeFileSync(path, PNG_1X1);
  return path;
}

function noFetch(t) {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('fetch must not be called'); };
  t.after(() => { globalThis.fetch = originalFetch; });
  return () => calls;
}

test('a missing API key throws ConfigError naming the env vars', async t => {
  const calls = noFetch(t);
  const judge = new VLLMJudge({ provider: 'openai', env: {}, cacheEnabled: false });

  await assert.rejects(
    judge.judgeScreenshot(fixtureImage(), 'Is the page readable?'),
    error => error instanceof ConfigError
      && error.message.includes('OPENAI_API_KEY')
      && error.message.includes('API_KEY')
      && error.message.includes('enabled: false')
      && error.details.provider === 'openai'
      && error.details.envVars.includes('OPENAI_API_KEY'),
  );
  assert.equal(calls(), 0);
});

test('claude names ANTHROPIC_API_KEY', async t => {
  noFetch(t);
  const judge = new VLLMJudge({ provider: 'claude', env: {}, cacheEnabled: false });

  await assert.rejects(
    judge.judgeScreenshot(fixtureImage(), 'Is the page readable?'),
    error => error instanceof ConfigError && error.message.includes('ANTHROPIC_API_KEY'),
  );
});

test('validateScreenshot surfaces the missing-key error to the caller', async t => {
  noFetch(t);
  await assert.rejects(
    validateScreenshot(fixtureImage(), 'Is the page readable?', { provider: 'gemini', env: {}, cacheEnabled: false }),
    error => error instanceof ConfigError && error.message.includes('GEMINI_API_KEY'),
  );
});

test('enabled: false is an explicit dry run that returns a disabled result', async t => {
  const calls = noFetch(t);
  const judge = new VLLMJudge({ provider: 'openai', env: {}, enabled: false, cacheEnabled: false });

  const result = await judge.judgeScreenshot(fixtureImage(), 'Is the page readable?');

  assert.equal(result.enabled, false);
  assert.equal(result.score, null);
  assert.equal(calls(), 0);
});

test('enabled: false wins over a configured key', async t => {
  const calls = noFetch(t);
  const judge = new VLLMJudge({ provider: 'openai', apiKey: 'test-key', enabled: false, env: {}, cacheEnabled: false });

  const result = await judge.judgeScreenshot(fixtureImage(), 'Is the page readable?');

  assert.equal(result.enabled, false);
  assert.equal(calls(), 0);
});
