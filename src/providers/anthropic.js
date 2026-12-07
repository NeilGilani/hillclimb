// Claude, through the official Anthropic SDK.
//
// Credentials come from the environment the way the SDK resolves them
// (ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, or an `ant auth login` profile).

import Anthropic from '@anthropic-ai/sdk';
import { VARIANTS_SCHEMA } from '../generate.js';

export function createAnthropic({ model, effort }) {
  const client = new Anthropic();
  const modelId = model || 'claude-opus-5-5';

  return {
    name: 'anthropic',
    model: modelId,
    async complete({ system, user }) {
      let response;
      try {
        response = await client.beta.messages.create({
          model: modelId,
          max_tokens: 16000,
          system,
          messages: [{ role: 'user', content: user }],
          output_config: {
            effort: effort || 'medium',
            format: { type: 'json_schema', schema: VARIANTS_SCHEMA },
          },
          // If a safety classifier declines the request, the API re-runs it on
          // a fallback model inside the same call instead of failing.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        });
      } catch (error) {
        if (error instanceof Anthropic.AuthenticationError) {
          throw new Error('Claude rejected the API credentials. Check ANTHROPIC_API_KEY.');
        }
        if (error instanceof Anthropic.RateLimitError) {
          throw new Error('Claude rate limit reached. Variants will be generated on the next evolve run.');
        }
        if (error instanceof Anthropic.BadRequestError) {
          throw new Error(`Claude rejected the request: ${error.message}`);
        }
        if (error instanceof Anthropic.APIError) {
          throw new Error(`Claude API error ${error.status ?? ''}: ${error.message}`);
        }
        throw error;
      }

      if (response.stop_reason === 'refusal') {
        const why = response.stop_details?.explanation || response.stop_details?.category || 'no reason given';
        throw new Error(`Claude declined to write variants for this element (${why}).`);
      }
      if (response.stop_reason === 'max_tokens') {
        throw new Error('Claude ran out of output tokens before finishing.');
      }
      return response.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('');
    },
  };
}
