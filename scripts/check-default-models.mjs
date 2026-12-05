#!/usr/bin/env node
/**
 * Fail when a default or tier model id is no longer offered by OpenRouter.
 *
 * Default model ids go stale as providers retire models; a delisted default
 * breaks every call that relies on it. OpenRouter's model list is public and
 * needs no key, so this runs on a schedule in CI.
 */
import { MODEL_TIERS, PROVIDER_CONFIGS } from '../src/provider-data.mjs';

const ids = new Set([PROVIDER_CONFIGS.openrouter.model, ...Object.values(MODEL_TIERS.openrouter)]);
const response = await fetch('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(30_000) });
if (!response.ok) {
  console.error(`OpenRouter model list: HTTP ${response.status}`);
  process.exit(2);
}
const listed = new Set((await response.json()).data.map(model => model.id));
const missing = [...ids].filter(id => !listed.has(id));
for (const id of ids) console.log(`${missing.includes(id) ? 'MISSING' : 'ok     '} ${id}`);
process.exit(missing.length ? 1 : 0);
