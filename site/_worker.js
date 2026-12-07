// Counts presses of the Copy button on the landing page.
// It stores numbers only: no cookies, no IP addresses, nothing about the visitor.
// KV has no atomic increment, so two presses in the same instant can count as one.

const AGENTS = new Set(['', 'claude-code', 'cursor', 'codex']);

const json = (body, status = 200) =>
  new Response(JSON.stringify(body, null, 2) + '\n', {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

async function bump(kv, key) {
  const n = parseInt((await kv.get(key)) || '0', 10) + 1;
  await kv.put(key, String(n));
}

async function copied(request, env, url) {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== url.host) return json({ error: 'wrong origin' }, 403);
  let body = {};
  try { body = await request.json(); } catch (e) { /* an empty body still counts as a press */ }
  const agent = AGENTS.has(body.agent) ? body.agent || 'every-agent' : 'other';
  const day = new Date().toISOString().slice(0, 10);
  const keys = ['clicks', 'clicks-day:' + day, 'agent:' + agent];
  // "first" is true the first time a given browser presses Copy, so it approximates people.
  if (body.first === true) keys.push('people', 'people-day:' + day);
  await Promise.all(keys.map((k) => bump(env.COUNTS, k)));
  return json({ ok: true });
}

async function stats(env) {
  const out = { people: 0, clicks: 0, by_agent: {}, by_day: {} };
  let cursor;
  do {
    const page = await env.COUNTS.list({ cursor });
    const values = await Promise.all(page.keys.map((k) => env.COUNTS.get(k.name)));
    page.keys.forEach((k, i) => {
      const n = parseInt(values[i] || '0', 10);
      const [kind, rest] = k.name.split(':');
      if (kind === 'people' || kind === 'clicks') out[kind] = n;
      else if (kind === 'agent') out.by_agent[rest] = n;
      else if (kind === 'clicks-day' || kind === 'people-day') {
        out.by_day[rest] = out.by_day[rest] || { people: 0, clicks: 0 };
        out.by_day[rest][kind === 'clicks-day' ? 'clicks' : 'people'] = n;
      }
    });
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return json({
    what: 'Presses of the Copy button on startup-site-design.pages.dev. "people" counts each browser once. Days are UTC. New presses can take a minute to show.',
    ...out,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/copied') return copied(request, env, url);
    if (url.pathname === '/api/stats') return stats(env);
    return env.ASSETS.fetch(request);
  },
};
