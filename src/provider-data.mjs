/**
 * Provider Data & Pricing Configuration
 * 
 * Central source of truth for provider configuration, models, and pricing.
 * Extracted from config.mjs to facilitate updates and prevent drift.
 * 
 * ⚠️ IMPORTANT: Model names should be verified against current provider documentation.
 * Some models may be preview-only, deprecated, or have different names in production.
*/

export const PROVIDER_NAMES = Object.freeze(['gemini', 'openai', 'claude', 'groq', 'openrouter']);
export const PROVIDER_ALIASES = Object.freeze({ anthropic: 'claude' });

export function canonicalizeProviderName(provider) {
  if (typeof provider !== 'string') return provider;
  const normalized = provider.toLowerCase().trim();
  return PROVIDER_ALIASES[normalized] || normalized;
}

/**
 * Model tiers for each provider
 * 
 * Models can be overridden via environment variables:
 * - VLM_MODEL_TIER: 'fast' | 'balanced' | 'best'
 * - VLM_MODEL: explicit model name override
 * 
 * GROQ INTEGRATION:
 * - Groq added for high-frequency decisions (10-60Hz temporal decisions)
 * - ~0.22s latency (vs 1-3s for other providers)
 * - 185-276 tokens/sec throughput
 * - OpenAI-compatible API
 * - Cost-competitive, free tier available
 * - Useful for: Fast tier decisions, high-Hz temporal decisions, real-time applications
 */
export const MODEL_TIERS = {
  gemini: {
    // Checked against Google's model list on 2026-12-05; 2.5 is deprecated.
    fast: 'gemini-3.5-flash-lite',
    balanced: 'gemini-4-hydrogen',
    best: 'gemini-4-carbon'
  },
  openai: {
    // Checked against OpenAI's model docs on 2026-12-05.
    fast: 'gpt-6-luna',
    balanced: 'gpt-6.1-terra',
    best: 'gpt-6.2-sol'
  },
  claude: {
    fast: 'claude-haiku-5-5',
    balanced: 'claude-sonnet-5-5',
    best: 'claude-opus-5-5'
  },
  groq: {
    // Qwen 3.6 27B is Groq's current broadly available vision model.
    fast: 'qwen/qwen3.6-27b',
    balanced: 'qwen/qwen3.6-27b',
    best: 'qwen/qwen3.6-27b'
  },
  openrouter: {
    // OpenRouter's moving aliases follow each new release of a family.
    // Results record the model that answered (`respondedModel`); pin an id
    // such as anthropic/claude-sonnet-5.5 when scores must stay comparable.
    fast: '~anthropic/claude-haiku-latest',
    balanced: '~anthropic/claude-sonnet-latest',
    best: '~anthropic/claude-opus-latest'
  }
};

/**
 * Default provider configurations
 * 
 * GROQ INTEGRATION:
 * - OpenAI-compatible API (easy migration)
 * - ~0.22s latency (10x faster than typical providers)
 * - Useful for high-frequency decisions (10-60Hz temporal decisions)
 * - Free tier available for testing
 */
export const PROVIDER_CONFIGS = {
  gemini: {
    name: 'gemini',
    apiUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-3.5-flash-lite',
    freeTier: true,
    pricing: { input: 0.30, output: 2.50 },
    priority: 1
  },
  openai: {
    name: 'openai',
    apiUrl: 'https://api.openai.com/v1',
    model: 'gpt-6.1-terra',
    freeTier: false,
    pricing: { input: 1.00, output: 5.00 },
    priority: 2
  },
  claude: {
    name: 'claude',
    apiUrl: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-5-5',
    freeTier: false,
    pricing: { input: 2.00, output: 10.00 },
    priority: 3
  },
  groq: {
    name: 'groq',
    apiUrl: 'https://api.groq.com/openai/v1', // OpenAI-compatible endpoint
    model: 'qwen/qwen3.6-27b',          // Vision-capable, up to 3 input images
    freeTier: true,                      // Free tier available
    pricing: { input: 0.60, output: 3.00 }, // Current Qwen 3.6 27B pricing per 1M tokens
    priority: 0,                         // Highest priority for high-frequency decisions
    latency: 220,                        // ~0.22s latency in ms (10x faster than typical)
    throughput: 200,                     // ~200 tokens/sec average
    visionSupported: true
  },
  openrouter: {
    name: 'openrouter',
    apiUrl: 'https://openrouter.ai/api/v1', // OpenAI-compatible endpoint
    // The auto router picks a current model per request, so this default
    // cannot go stale. Results record the model that answered
    // (`respondedModel`) and the cost OpenRouter reports. Pin a model (or a
    // tier) when scores must be compared across runs.
    model: 'openrouter/auto',
    freeTier: false,
    pricing: { input: 2.00, output: 10.00 }, // Pre-call estimate only
    priority: 2,
    visionSupported: true
  }
};
