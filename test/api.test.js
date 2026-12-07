import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { createMock } from '../src/providers/mock.js';
import { validateVariants, parseJsonReply } from '../src/generate.js';
import { cleanText, globMatch } from '../src/util.js';

const UA = 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/130 Safari/537.36';

async function start() {
  const app = await createApp({
    dbPath: ':memory:',
    provider: createMock(),
    adminToken: 'test-token',
    demo: false,
    rateLimit: 0,
    evolveMinutes: 0,
    config: { minExposures: 50 },
  });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const admin = async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { authorization: 'Bearer test-token', 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json() };
  };
  const visitor = async (path, body, ua = UA) => {
    const res = await fetch(base + path, { method: 'POST', headers: { 'user-agent': ua }, body: JSON.stringify(body) });
    return res.json();
  };
  return { app, base, admin, visitor };
}

test('helpers', () => {
  assert.equal(cleanText('  <b>Hi</b>\n there<script>x</script> '), 'Hi there x');
  assert.ok(globMatch('*', '/anything'));
  assert.ok(globMatch('/pricing*', '/pricing/teams'));
  assert.ok(!globMatch('/pricing', '/pricing/teams'));
  assert.ok(globMatch('/a.b', '/a.b') && !globMatch('/a.b', '/aXb'));
  assert.deepEqual(parseJsonReply('Sure!\n```json\n{"variants":[]}\n```'), { variants: [] });

  const kept = validateVariants(
    { variants: [
      { content: 'Start free', rationale: 'dup of control' },
      { content: '"Try it <i>now</i>"', rationale: 'ok' },
      { content: 'try it NOW!', rationale: 'dup of previous' },
      { content: 'x'.repeat(500), rationale: 'too long' },
      { content: 'Begin today', rationale: 'already tried' },
      { content: 'Open your first note', rationale: 'ok' },
    ] },
    { control: 'Start free', existing: ['Begin today'], count: 5 },
  );
  assert.deepEqual(kept.map((v) => v.content), ['Try it now', 'Open your first note']);
});

test('admin API needs the token', async () => {
  const { app, base } = await start();
  try {
    assert.equal((await fetch(`${base}/api/sites`)).status, 401);
    assert.equal((await fetch(`${base}/api/sites`, { headers: { authorization: 'Bearer nope' } })).status, 401);
    assert.equal((await fetch(`${base}/hc.js`)).status, 200);
    assert.equal((await fetch(`${base}/../package.json`)).status, 404);
  } finally {
    await app.close();
  }
});

test('the whole loop: discover, generate, approve, serve, count, retire, refill, promote', async () => {
  const { app, admin, visitor } = await start();
  try {
    const site = (await admin('POST', '/api/sites', { name: 'Shop', brand: 'Plain and direct.' })).data;
    await admin('PATCH', `/api/sites/${site.id}`, { goal: 'click:#buy' });
    const key = site.key;

    // The snippet reports a data-hc slot it found; the element is created with that text as the baseline.
    let decision = await visitor('/v1/decide', { site: key, vid: 'visitor00001', url: '/' });
    assert.equal(decision.discover, true);
    assert.deepEqual(decision.elements, []);
    await visitor('/v1/event', {
      site: key, type: 'discover',
      items: [{ name: 'headline', text: 'Buy better socks', tag: 'H1' }],
      page: { path: '/', title: 'Socks' },
    });

    let detail = (await admin('GET', `/api/sites/${site.id}`)).data;
    assert.equal(detail.elements.length, 1);
    const elementId = detail.elements[0].id;
    assert.equal(detail.elements[0].control, 'Buy better socks');

    // Generation was queued in the background; wait for it.
    for (let i = 0; i < 50 && !(await admin('GET', `/api/elements/${elementId}`)).data.variants.some((v) => v.status === 'pending'); i++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    let report = (await admin('GET', `/api/elements/${elementId}`)).data;
    const pending = report.variants.filter((v) => v.status === 'pending');
    assert.equal(pending.length, 3, 'fills the open challenger slots');

    // Nothing is served until a human approves it.
    decision = await visitor('/v1/decide', { site: key, vid: 'visitor00001', url: '/' });
    assert.deepEqual(decision.elements, []);
    assert.equal(decision.goals.length, 1);

    // Pending variants can be previewed on the real page without being recorded.
    const preview = await visitor('/v1/decide', { site: key, vid: 'visitor00001', url: '/', preview: pending[0].id });
    assert.equal(preview.elements[0].content, pending[0].content);

    const [good, bad, rejected] = pending;
    await admin('PATCH', `/api/variants/${good.id}`, { action: 'approve' });
    await admin('PATCH', `/api/variants/${bad.id}`, { action: 'approve' });
    await admin('PATCH', `/api/variants/${rejected.id}`, { action: 'reject' });

    // Visitors: sticky assignment, the control is served as "leave the page alone".
    const first = await visitor('/v1/decide', { site: key, vid: 'visitor00002', url: '/', seg: 'd:n' });
    const again = await visitor('/v1/decide', { site: key, vid: 'visitor00002', url: '/', seg: 'd:n' });
    assert.equal(first.elements.length, 1);
    assert.equal(first.elements[0].variant_id, again.elements[0].variant_id);

    // Bots get the page as it is and are never counted.
    const bot = await visitor('/v1/decide', { site: key, vid: 'visitor00003', url: '/' }, 'Googlebot/2.1');
    assert.deepEqual(bot.elements, []);

    // Traffic with a known truth: "good" converts well, "bad" badly.
    const truth = { [good.id]: 0.3, [bad.id]: 0.02 };
    let seed = 42;
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 900; i++) {
      const vid = `sim${String(i).padStart(9, '0')}`;
      const d = await visitor('/v1/decide', { site: key, vid, url: '/', seg: i % 2 ? 'm:n' : 'd:n' });
      const shown = d.elements[0];
      if (shown.variant_id !== good.id && shown.variant_id !== bad.id) assert.equal(shown.content, null);
      await visitor('/v1/event', { site: key, vid, type: 'expose', elements: [elementId] });
      await visitor('/v1/event', { site: key, vid, type: 'expose', elements: [elementId] }); // duplicate: ignored
      if (rand() < (truth[shown.variant_id] ?? 0.1)) {
        await visitor('/v1/event', { site: key, vid, type: 'convert', elements: [elementId] });
        await visitor('/v1/event', { site: key, vid, type: 'convert', elements: [elementId] });
      }
    }
    // A conversion with no exposure does not count.
    await visitor('/v1/decide', { site: key, vid: 'unexposed001', url: '/' });
    await visitor('/v1/event', { site: key, vid: 'unexposed001', type: 'convert', elements: [elementId] });

    report = (await admin('GET', `/api/elements/${elementId}`)).data;
    const byId = Object.fromEntries(report.variants.map((v) => [v.id, v]));
    assert.equal(report.totals.visitors, 900, 'each visitor is counted once');
    assert.ok(byId[good.id].n > byId[bad.id].n * 3, 'the bandit moved traffic to the better variant');
    assert.ok(Math.abs(byId[good.id].observed - 0.3) < 0.06);
    assert.equal(byId[good.id].verdict, 'winning');
    // The bandit starves a bad variant long before it has many visitors; it must still be retired.
    assert.ok(['losing', 'outpaced'].includes(byId[bad.id].verdict), `bad variant is ${byId[bad.id].verdict} at n=${byId[bad.id].n}`);
    assert.equal(report.winner, good.id);
    assert.ok(byId[good.id].segments['m:n'].n > 0 && byId[good.id].segments['d:n'].n > 0);

    // Evolve: the loser is retired and new challengers are written to replace it.
    const evolved = (await admin('POST', `/api/elements/${elementId}/evolve`)).data;
    assert.deepEqual(evolved.retired, [bad.id]);
    assert.equal(evolved.generated.length, 2);
    report = (await admin('GET', `/api/elements/${elementId}`)).data;
    assert.equal(report.variants.find((v) => v.id === bad.id).status, 'retired');
    const contents = report.variants.map((v) => v.content.toLowerCase());
    assert.equal(new Set(contents).size, contents.length, 'never proposes text that was already tried');

    // A visitor whose variant was retired is moved to one that is still running.
    const moved = await visitor('/v1/decide', { site: key, vid: 'visitor00002', url: '/' });
    assert.notEqual(moved.elements[0].variant_id, bad.id);

    // Promote the winner: it becomes the baseline, and the old baseline is archived.
    assert.equal((await admin('POST', `/api/variants/${good.id}/promote`)).status, 200);
    report = (await admin('GET', `/api/elements/${elementId}`)).data;
    assert.equal(report.variants.find((v) => v.id === good.id).status, 'control');
    assert.equal(report.variants.filter((v) => v.status === 'control').length, 1);
    assert.equal(report.variants.filter((v) => v.status === 'live').length, 0);

    // Pausing stops serving.
    await admin('PATCH', `/api/elements/${elementId}`, { status: 'paused' });
    const paused = await visitor('/v1/decide', { site: key, vid: 'visitor00009', url: '/' });
    assert.deepEqual(paused.elements, []);
  } finally {
    await app.close();
  }
});

test('elements added by selector wait for the snippet, and the picker needs a valid token', async () => {
  const { app, admin, visitor } = await start();
  try {
    const site = (await admin('POST', '/api/sites', { name: 'Docs' })).data;
    const created = await admin('POST', `/api/sites/${site.id}/elements`, {
      name: 'Pricing CTA', selector: '.cta', url_pattern: '/pricing*', goal: 'url:/thanks',
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.status, 'awaiting');

    const elsewhere = await visitor('/v1/decide', { site: site.key, vid: 'visitor00001', url: '/' });
    assert.deepEqual(elsewhere.capture, []);
    const onPage = await visitor('/v1/decide', { site: site.key, vid: 'visitor00001', url: '/pricing/teams' });
    assert.equal(onPage.capture[0].selector, '.cta');

    await visitor('/v1/event', {
      site: site.key, type: 'discover',
      items: [{ id: created.data.id, text: 'See plans', tag: 'A' }], page: { path: '/pricing/teams' },
    });
    const report = (await admin('GET', `/api/elements/${created.data.id}`)).data;
    assert.equal(report.element.status, 'active');
    assert.equal(report.variants.find((v) => v.status === 'control').content, 'See plans');
    assert.deepEqual(report.element.goal, { type: 'url', value: '/thanks' });

    const badPick = await visitor('/v1/pick', { site: site.key, token: 'wrong', selector: 'h1', text: 'Hello' });
    assert.ok(badPick.error);
    const { token } = (await admin('POST', `/api/sites/${site.id}/pick-token`)).data;
    const goodPick = await visitor('/v1/pick', {
      site: site.key, token, selector: 'body > h1', text: 'Hello there', goal: 'click:#go', page: { path: '/' },
    });
    assert.equal(goodPick.ok, true);

    assert.equal((await admin('POST', `/api/sites/${site.id}/elements`, { selector: 'h2', goal: 'nonsense' })).status, 400);
    assert.deepEqual(await visitor('/v1/decide', { site: 'no-such-site', vid: 'visitor00001', url: '/' }).then((d) => d.elements), []);
  } finally {
    await app.close();
  }
});
