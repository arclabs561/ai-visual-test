/**
 * Tests for load-env.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert';
import { writeFileSync, unlinkSync, existsSync, mkdirSync, rmdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { loadEnv } from '../../src/load-env.js';

const TEST_DIR = join(tmpdir(), 'ai-visual-test-load-env');
const ORIGINAL_DISABLE_ENV_FILE = process.env.AI_VISUAL_TEST_DISABLE_ENV_FILE;

test.beforeEach(() => {
  delete process.env.AI_VISUAL_TEST_DISABLE_ENV_FILE;
  if (existsSync(TEST_DIR)) {
    try {
      rmdirSync(TEST_DIR, { recursive: true });
    } catch (e) {
      // Ignore cleanup errors
    }
  }
  mkdirSync(TEST_DIR, { recursive: true });
});

test.afterEach(() => {
  if (existsSync(TEST_DIR)) {
    try {
      const envFile = join(TEST_DIR, '.env');
      if (existsSync(envFile)) {
        unlinkSync(envFile);
      }
      rmdirSync(TEST_DIR, { recursive: true });
    } catch (e) {
      // Ignore cleanup errors
    }
  }
  if (ORIGINAL_DISABLE_ENV_FILE === undefined) delete process.env.AI_VISUAL_TEST_DISABLE_ENV_FILE;
  else process.env.AI_VISUAL_TEST_DISABLE_ENV_FILE = ORIGINAL_DISABLE_ENV_FILE;
});

test('loadEnv - returns false when no .env file', () => {
  const result = loadEnv(TEST_DIR);
  assert.strictEqual(result, false);
});

test('loadEnv - respects explicit env-file disablement', () => {
  const previous = process.env.AI_VISUAL_TEST_DISABLE_ENV_FILE;
  process.env.AI_VISUAL_TEST_DISABLE_ENV_FILE = '1';
  try {
    assert.strictEqual(loadEnv(TEST_DIR), false);
  } finally {
    if (previous === undefined) delete process.env.AI_VISUAL_TEST_DISABLE_ENV_FILE;
    else process.env.AI_VISUAL_TEST_DISABLE_ENV_FILE = previous;
  }
});

test('loadEnv - loads .env file', () => {
  const envFile = join(TEST_DIR, '.env');
  // Use whitelisted keys for testing with valid provider value
  writeFileSync(envFile, 'GEMINI_API_KEY=test_value\nVLM_PROVIDER=gemini');
  
  const originalValue = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.VLM_PROVIDER;
  
  try {
    const result = loadEnv(TEST_DIR);
    assert.strictEqual(result, true);
    assert.strictEqual(process.env.GEMINI_API_KEY, 'test_value');
    assert.strictEqual(process.env.VLM_PROVIDER, 'gemini');
  } finally {
    if (originalValue) {
      process.env.GEMINI_API_KEY = originalValue;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    delete process.env.VLM_PROVIDER;
  }
});

test('loadEnv - supports OpenRouter configuration', () => {
  const envFile = join(TEST_DIR, '.env');
  writeFileSync(envFile, 'OPENROUTER_API_KEY=test_value\nVLM_PROVIDER=openrouter');

  const originalKey = process.env.OPENROUTER_API_KEY;
  const originalProvider = process.env.VLM_PROVIDER;
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.VLM_PROVIDER;

  try {
    assert.strictEqual(loadEnv(TEST_DIR), true);
    assert.strictEqual(process.env.OPENROUTER_API_KEY, 'test_value');
    assert.strictEqual(process.env.VLM_PROVIDER, 'openrouter');
  } finally {
    if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = originalKey;
    if (originalProvider === undefined) delete process.env.VLM_PROVIDER;
    else process.env.VLM_PROVIDER = originalProvider;
  }
});

test('loadEnv - canonicalizes anthropic provider alias', () => {
  const envFile = join(TEST_DIR, '.env');
  writeFileSync(envFile, 'ANTHROPIC_API_KEY=test_value\nVLM_PROVIDER=anthropic');

  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.VLM_PROVIDER;
  try {
    assert.strictEqual(loadEnv(TEST_DIR), true);
    assert.strictEqual(process.env.VLM_PROVIDER, 'claude');
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.VLM_PROVIDER;
  }
});

test('loadEnv - skips comments', () => {
  const envFile = join(TEST_DIR, '.env');
  // Use whitelisted key for testing
  writeFileSync(envFile, '# This is a comment\nGEMINI_API_KEY=test_value');
  
  const originalValue = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  
  try {
    const result = loadEnv(TEST_DIR);
    assert.strictEqual(result, true);
    assert.strictEqual(process.env.GEMINI_API_KEY, 'test_value');
  } finally {
    if (originalValue) {
      process.env.GEMINI_API_KEY = originalValue;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
  }
});

test('loadEnv - removes quotes', () => {
  const envFile = join(TEST_DIR, '.env');
  // Use whitelisted keys for testing with valid provider value
  writeFileSync(envFile, 'GEMINI_API_KEY="quoted_value"\nVLM_PROVIDER=\'openai\'');
  
  const originalValue = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.VLM_PROVIDER;
  
  try {
    const result = loadEnv(TEST_DIR);
    assert.strictEqual(result, true);
    assert.strictEqual(process.env.GEMINI_API_KEY, 'quoted_value');
    assert.strictEqual(process.env.VLM_PROVIDER, 'openai');
  } finally {
    if (originalValue) {
      process.env.GEMINI_API_KEY = originalValue;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    delete process.env.VLM_PROVIDER;
  }
});

test('loadEnv - respects existing env vars', () => {
  const envFile = join(TEST_DIR, '.env');
  // Use whitelisted key for testing
  writeFileSync(envFile, 'GEMINI_API_KEY=env_file_value');
  
  process.env.GEMINI_API_KEY = 'existing_value';
  
  try {
    const result = loadEnv(TEST_DIR);
    assert.strictEqual(result, true);
    assert.strictEqual(process.env.GEMINI_API_KEY, 'existing_value'); // Should not override
  } finally {
    delete process.env.GEMINI_API_KEY;
  }
});

test('importing the library does not read .env; calling loadEnv() does', () => {
  writeFileSync(join(TEST_DIR, '.env'), 'GEMINI_API_KEY=from-dotenv-file\nAI_VISUAL_TEST_CACHE=1');
  const modules = ['index.js', 'config.js', 'data-extractor.js']
    .map(name => fileURLToPath(new URL(`../../src/${name}`, import.meta.url)));
  const loadEnvModule = fileURLToPath(new URL('../../src/load-env.js', import.meta.url));
  const script = [
    ...modules.map(path => `await import(${JSON.stringify(path)});`),
    'const afterImport = process.env.GEMINI_API_KEY ?? null;',
    `const { loadEnv } = await import(${JSON.stringify(loadEnvModule)});`,
    'loadEnv();',
    'console.log(JSON.stringify({ afterImport, afterLoad: process.env.GEMINI_API_KEY ?? null, cache: process.env.AI_VISUAL_TEST_CACHE ?? null }));',
  ].join('\n');
  const env = { ...process.env };
  delete env.AI_VISUAL_TEST_DISABLE_ENV_FILE;
  delete env.GEMINI_API_KEY;
  delete env.AI_VISUAL_TEST_CACHE;

  const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: TEST_DIR, env, encoding: 'utf8',
  });

  assert.strictEqual(child.status, 0, child.stderr);
  const lastLine = child.stdout.trim().split('\n').at(-1);
  assert.deepStrictEqual(JSON.parse(lastLine), {
    afterImport: null,
    afterLoad: 'from-dotenv-file',
    cache: '1',
  });
});

test('loadEnv - ignores non-whitelisted keys', () => {
  const envFile = join(TEST_DIR, '.env');
  // Include both whitelisted and non-whitelisted keys
  writeFileSync(envFile, 'GEMINI_API_KEY=allowed_value\nMALICIOUS_KEY=should_be_ignored\nANOTHER_BAD_KEY=also_ignored');
  
  delete process.env.GEMINI_API_KEY;
  delete process.env.MALICIOUS_KEY;
  delete process.env.ANOTHER_BAD_KEY;
  
  try {
    const result = loadEnv(TEST_DIR);
    assert.strictEqual(result, true);
    // Whitelisted key should be set
    assert.strictEqual(process.env.GEMINI_API_KEY, 'allowed_value');
    // Non-whitelisted keys should be ignored
    assert.strictEqual(process.env.MALICIOUS_KEY, undefined);
    assert.strictEqual(process.env.ANOTHER_BAD_KEY, undefined);
  } finally {
    delete process.env.GEMINI_API_KEY;
    delete process.env.MALICIOUS_KEY;
    delete process.env.ANOTHER_BAD_KEY;
  }
});
