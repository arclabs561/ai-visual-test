/**
 * Checklist judging: every question gets yes/no/unclear with evidence, the
 * judge is a fixed model, and the reply carries no score.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { evaluateChecklist, parseChecklistOutcome, OpenRouterVisionEvaluatorError } from '../../src/checklist.js';

const MODEL = 'anthropic/claude-haiku-5.5';
const QUESTIONS = [
  { id: 'title-visible', question: 'Is the page title fully visible?' },
  { id: 'no-overlap', question: 'Is no text overlapping other text?' },
];

function screenshot() {
  const directory = mkdtempSync(join(tmpdir(), 'checklist-'));
  const path = join(directory, 'screen.png');
  writeFileSync(path, Buffer.from('89504e470d0a1a0a0000000d494844520000000100000001', 'hex'));
  return { directory, path };
}

function reply(items, model = MODEL) {
  return new Response(JSON.stringify({
    choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ items }) } }],
    model,
    usage: { prompt_tokens: 40, completion_tokens: 20, total_tokens: 60, cost: 0.00003 },
  }), { headers: { 'content-type': 'application/json' } });
}

const ANSWERS = [
  { id: 'no-overlap', answer: 'no', evidence: 'The footer covers the last line of the price.' },
  { id: 'title-visible', answer: 'yes', evidence: 'Heading reads "Checkout" at the top.' },
];

test('answers every question in the order asked, with evidence and no score', async () => {
  const { directory, path } = screenshot();
  try {
    let body;
    const result = await evaluateChecklist({
      model: MODEL, imagePaths: [path], questions: QUESTIONS, context: 'A checkout page',
      apiKey: 'test-key', seed: 7, temperature: 0.2,
      fetchImplementation: async (_url, init) => { body = JSON.parse(init.body); return reply(ANSWERS); },
    });
    assert.deepEqual(result.items.map(item => [item.id, item.answer]), [['title-visible', 'yes'], ['no-overlap', 'no']]);
    assert.match(result.items[1].evidence, /footer/);
    assert.equal('score' in result, false);
    assert.equal(result.model, MODEL);
    assert.equal(result.usage.cost, 0.00003);

    // The request asks for exactly these ids, denies data collection, and
    // carries the per-call sampling settings, which the receipt records.
    const schema = body.response_format.json_schema.schema.properties.items;
    assert.deepEqual(schema.items.properties.id.enum, ['title-visible', 'no-overlap']);
    assert.equal(schema.minItems, 2);
    assert.deepEqual(body.provider, { data_collection: 'deny' });
    assert.equal(body.seed, 7);
    assert.equal(body.temperature, 0.2);
    assert.equal(result.requestConfig.seed, 7);
    assert.equal(result.requestConfig.temperature, 0.2);
    assert.match(body.messages[0].content[0].text, /title-visible: Is the page title fully visible\?/);
    assert.match(body.messages[0].content[0].text, /A checkout page/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('defaults to temperature 0 and sends no seed unless asked', async () => {
  const { directory, path } = screenshot();
  try {
    let body;
    const result = await evaluateChecklist({
      model: MODEL, imagePaths: [path], questions: QUESTIONS, apiKey: 'test-key',
      fetchImplementation: async (_url, init) => { body = JSON.parse(init.body); return reply(ANSWERS); },
    });
    assert.equal(body.temperature, 0);
    assert.equal('seed' in body, false);
    assert.equal('seed' in result.requestConfig, false);
    assert.equal('temperature' in result.requestConfig, false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('refuses routers and moving aliases as the judge', async () => {
  const { directory, path } = screenshot();
  try {
    for (const model of ['openrouter/auto', '~anthropic/claude-haiku-latest']) {
      await assert.rejects(
        evaluateChecklist({ model, imagePaths: [path], questions: QUESTIONS, apiKey: 'test-key',
          fetchImplementation: async () => assert.fail('must not call the provider') }),
        error => error instanceof OpenRouterVisionEvaluatorError && /fixed model id/.test(error.message),
      );
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('rejects repeated or malformed question ids before calling', async () => {
  const { directory, path } = screenshot();
  try {
    for (const questions of [[QUESTIONS[0], QUESTIONS[0]], [{ id: 'has space', question: 'Q?' }], []]) {
      await assert.rejects(
        evaluateChecklist({ model: MODEL, imagePaths: [path], questions, apiKey: 'test-key',
          fetchImplementation: async () => assert.fail('must not call the provider') }),
        OpenRouterVisionEvaluatorError,
      );
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('parse rejects missing, repeated, unknown and scored answers', () => {
  const ids = ['a', 'b'];
  const ok = { id: 'a', answer: 'yes', evidence: 'x' };
  const cases = [
    { items: [ok] },                                                   // b unanswered
    { items: [ok, ok] },                                               // a twice
    { items: [ok, { id: 'c', answer: 'no', evidence: 'x' }] },         // unknown id
    { items: [ok, { id: 'b', answer: 'maybe', evidence: 'x' }] },      // bad answer
    { items: [ok, { id: 'b', answer: 'no', evidence: 'x', score: 3 }] }, // extra field
    { items: [ok, { id: 'b', answer: 'no', evidence: 'x' }], score: 7 }, // overall score
  ];
  for (const reply of cases) {
    assert.throws(() => parseChecklistOutcome(JSON.stringify(reply), ids), OpenRouterVisionEvaluatorError, JSON.stringify(reply));
  }
  assert.deepEqual(
    parseChecklistOutcome(JSON.stringify({ items: [{ id: 'b', answer: 'unclear', evidence: ' cut off ' }, ok] }), ids),
    [ok, { id: 'b', answer: 'unclear', evidence: 'cut off' }],
  );
});
