// Any server that speaks the OpenAI chat-completions format: OpenAI itself,
// and local or hosted model servers such as Ollama, LM Studio, vLLM, Groq and
// OpenRouter. This is how hillclimb runs with no paid API at all.

export function createOpenAICompatible({ name, baseUrl, apiKey, model }) {
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;

  return {
    name,
    model,
    async complete({ system, user }) {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(180_000),
      });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 300);
        throw new Error(`${name} returned HTTP ${response.status}: ${detail}`);
      }
      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error(`${name} returned an empty reply.`);
      return content;
    },
  };
}

/** Ask a local Ollama server which models it has. Returns [] when it is not running. */
export async function listOllamaModels(host) {
  try {
    const response = await fetch(`${host}/api/tags`, { signal: AbortSignal.timeout(1500) });
    if (!response.ok) return [];
    const data = await response.json();
    return (data.models || []).map((m) => ({ name: m.name, size: m.size || 0 }));
  } catch {
    return [];
  }
}
