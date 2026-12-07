// Picks the model that writes variants.
//
//   HILLCLIMB_LLM=anthropic   Claude (needs Anthropic credentials)
//   HILLCLIMB_LLM=openai      OpenAI, or any OpenAI-compatible server via OPENAI_BASE_URL
//   HILLCLIMB_LLM=ollama      a local Ollama server, free
//   HILLCLIMB_LLM=mock        canned rewrites, for tests and demos with no model
//
// With HILLCLIMB_LLM unset: Claude if Anthropic credentials are present, else
// OpenAI if OPENAI_API_KEY is set, else Ollama if it is running, else mock.

import { createOpenAICompatible, listOllamaModels } from './openai-compatible.js';
import { createMock } from './mock.js';

export async function createProvider(env = process.env) {
  const model = env.HILLCLIMB_MODEL || '';
  const ollamaHost = (env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  let choice = (env.HILLCLIMB_LLM || '').toLowerCase();

  if (!choice) {
    if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) choice = 'anthropic';
    else if (env.OPENAI_API_KEY) choice = 'openai';
    else if ((await listOllamaModels(ollamaHost)).length) choice = 'ollama';
    else choice = 'mock';
  }

  if (choice === 'anthropic') {
    const { createAnthropic } = await import('./anthropic.js');
    return createAnthropic({ model, effort: env.HILLCLIMB_EFFORT });
  }

  if (choice === 'openai') {
    if (!model) throw new Error('HILLCLIMB_LLM=openai needs HILLCLIMB_MODEL set to the model name to use.');
    return createOpenAICompatible({
      name: 'openai',
      baseUrl: env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      apiKey: env.OPENAI_API_KEY,
      model,
    });
  }

  if (choice === 'ollama') {
    let chosen = model;
    if (!chosen) {
      // Biggest installed model: copywriting quality tracks model size.
      const models = await listOllamaModels(ollamaHost);
      if (!models.length) throw new Error(`HILLCLIMB_LLM=ollama but no Ollama models found at ${ollamaHost}.`);
      chosen = models.sort((a, b) => b.size - a.size)[0].name;
    }
    return createOpenAICompatible({ name: 'ollama', baseUrl: `${ollamaHost}/v1`, model: chosen });
  }

  if (choice === 'mock') return createMock();

  throw new Error(`Unknown HILLCLIMB_LLM "${choice}". Use anthropic, openai, ollama or mock.`);
}
