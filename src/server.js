#!/usr/bin/env node
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize as normalizePath } from 'node:path';
import { fileURLToPath } from 'node:url';

import { openDb } from './db.js';
import { createCore } from './core.js';
import { createProvider } from './providers/index.js';
import { cleanText, id, now, safeEqual } from './util.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const PUBLIC_DIR = join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};
const MAX_BODY = 64 * 1024;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function createApp(options = {}) {
  const env = options.env || process.env;
  const dataDir = options.dataDir || env.HILLCLIMB_DATA || join(ROOT, 'data');
  const inMemory = options.dbPath === ':memory:';
  if (!inMemory) mkdirSync(dataDir, { recursive: true });

  const db = openDb(options.dbPath || join(dataDir, 'hillclimb.db'));
  const provider = options.provider || (await createProvider(env));
  const core = createCore({ db, provider, config: options.config });

  // ---------- admin token ----------
  let adminToken = options.adminToken || env.HILLCLIMB_ADMIN_TOKEN;
  if (!adminToken) {
    const tokenFile = join(dataDir, 'admin-token');
    if (!inMemory && existsSync(tokenFile)) adminToken = readFileSync(tokenFile, 'utf8').trim();
    if (!adminToken) {
      adminToken = id(32);
      if (!inMemory) writeFileSync(tokenFile, `${adminToken}\n`, { mode: 0o600 });
    }
  }

  // ---------- demo site ----------
  if (options.demo !== false && env.HILLCLIMB_DEMO !== '0') {
    const any = db.get('SELECT id FROM sites LIMIT 1');
    if (!any) {
      const site = core.createSite({
        name: 'Demo: Lumen notes',
        brand:
          'Lumen is a note-taking app for people who think in outlines. Voice: calm, plain, a little dry. ' +
          'Facts you may use: free plan with unlimited notes; works offline; syncs across devices; markdown export.',
      });
      db.run("UPDATE sites SET key = 'hc_demo', goal_type = 'click', goal_value = '[data-goal=signup]' WHERE id = ?", site.id);
    }
  }

  // ---------- rate limit for public endpoints ----------
  const perMinute = Number(options.rateLimit ?? env.HILLCLIMB_RATE_LIMIT ?? 600);
  const buckets = new Map();
  function limited(ip) {
    if (!perMinute) return false;
    const t = now();
    let bucket = buckets.get(ip);
    if (!bucket || t > bucket.reset) {
      bucket = { count: 0, reset: t + 60_000 };
      buckets.set(ip, bucket);
    }
    return ++bucket.count > perMinute;
  }
  const sweep = setInterval(() => {
    const t = now();
    for (const [ip, bucket] of buckets) if (t > bucket.reset) buckets.delete(ip);
  }, 60_000);
  sweep.unref();

  // ---------- helpers ----------
  const snippet = readFileSync(join(HERE, 'snippet.js'), 'utf8');
  const picker = readFileSync(join(HERE, 'picker.js'), 'utf8');
  const demoPage = readFileSync(join(ROOT, 'demo', 'index.html'), 'utf8');

  function send(res, status, body, headers = {}) {
    const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, {
      'content-type': typeof body === 'string' || Buffer.isBuffer(body) ? 'text/plain; charset=utf-8' : 'application/json',
      ...headers,
    });
    res.end(payload);
  }

  async function readJson(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) throw new HttpError(413, 'Request body too large.');
      chunks.push(chunk);
    }
    if (!chunks.length) return {};
    try {
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      throw new HttpError(400, 'Body must be JSON.');
    }
  }

  const CORS = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, GET, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400',
  };

  function requireAdmin(req) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token || !safeEqual(token, adminToken)) throw new HttpError(401, 'Missing or wrong admin token.');
  }

  function need(value, message = 'Not found.') {
    if (!value) throw new HttpError(404, message);
    return value;
  }

  function siteView(site) {
    const elements = db.all('SELECT id FROM elements WHERE site_id = ?', site.id);
    const pending = db.get(
      "SELECT COUNT(*) AS c FROM variants v JOIN elements e ON e.id = v.element_id WHERE e.site_id = ? AND v.status = 'pending'",
      site.id,
    ).c;
    const totals = db.get(
      `SELECT COUNT(a.exposed_at) AS visitors, COUNT(a.converted_at) AS conversions
         FROM assignments a JOIN elements e ON e.id = a.element_id
        WHERE e.site_id = ? AND a.exposed_at IS NOT NULL`,
      site.id,
    );
    const { pick_token, pick_expires, ...rest } = site;
    return { ...rest, elements: elements.length, pending, visitors: totals.visitors, conversions: totals.conversions };
  }

  function elementSummary(elementId) {
    const data = core.report(elementId, { draws: 1000 });
    const live = data.variants.filter((v) => v.status === 'live');
    const best = live.filter((v) => v.stats && v.n >= core.settings.minExposures).sort((a, b) => b.stats.lift - a.stats.lift)[0];
    return {
      ...data.element,
      live: live.length,
      pending: data.variants.filter((v) => v.status === 'pending').length,
      visitors: data.totals.visitors,
      conversions: data.totals.conversions,
      control: data.variants.find((v) => v.status === 'control')?.content || null,
      best: best ? { content: best.content, lift: best.stats.lift, pBeatsControl: best.stats.pBeatsControl } : null,
      winner: data.winner,
      generating: core.isGenerating(elementId),
    };
  }

  // ---------- admin API ----------
  async function api(req, res, url) {
    requireAdmin(req);
    const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
    const method = req.method;
    const body = method === 'POST' || method === 'PATCH' ? await readJson(req) : {};
    const [head, a, b] = parts;

    if (head === 'state' && method === 'GET') {
      return send(res, 200, {
        provider: { name: provider.name, model: provider.model },
        settings: core.settings,
        origin: options.publicUrl || env.HILLCLIMB_PUBLIC_URL || null,
      });
    }

    if (head === 'sites' && !a) {
      if (method === 'GET') return send(res, 200, db.all('SELECT * FROM sites ORDER BY created_at').map(siteView));
      if (method === 'POST') {
        if (!cleanText(body.name)) throw new HttpError(400, 'A site needs a name.');
        return send(res, 201, siteView(core.createSite(body)));
      }
    }

    if (head === 'sites' && a) {
      const site = need(core.siteById(a), 'Site not found.');

      if (!b && method === 'GET') {
        const elements = db.all('SELECT id FROM elements WHERE site_id = ? ORDER BY created_at', site.id);
        return send(res, 200, { site: siteView(site), elements: elements.map((e) => elementSummary(e.id)) });
      }
      if (!b && method === 'PATCH') {
        const next = {
          name: body.name != null ? cleanText(body.name, 80) || site.name : site.name,
          domain: body.domain != null ? cleanText(body.domain, 200) : site.domain,
          brand: body.brand != null ? String(body.brand).slice(0, 4000) : site.brand,
          auto_approve: body.auto_approve != null ? Number(Boolean(body.auto_approve)) : site.auto_approve,
          auto_discover: body.auto_discover != null ? Number(Boolean(body.auto_discover)) : site.auto_discover,
          goal_type: site.goal_type,
          goal_value: site.goal_value,
        };
        if ('goal' in body) {
          const goal = parseGoal(body.goal);
          next.goal_type = goal ? goal.type : null;
          next.goal_value = goal ? goal.value : null;
        }
        db.run(
          'UPDATE sites SET name = ?, domain = ?, brand = ?, auto_approve = ?, auto_discover = ?, goal_type = ?, goal_value = ? WHERE id = ?',
          next.name,
          next.domain,
          next.brand,
          next.auto_approve,
          next.auto_discover,
          next.goal_type,
          next.goal_value,
          site.id,
        );
        return send(res, 200, siteView(core.siteById(site.id)));
      }
      if (!b && method === 'DELETE') {
        db.run('DELETE FROM sites WHERE id = ?', site.id);
        return send(res, 200, { ok: true });
      }
      if (b === 'pick-token' && method === 'POST') {
        const token = id(24);
        db.run('UPDATE sites SET pick_token = ?, pick_expires = ? WHERE id = ?', token, now() + 60 * 60 * 1000, site.id);
        return send(res, 200, { token, expires_in_minutes: 60 });
      }
      if (b === 'elements' && method === 'POST') {
        if (!body.selector) throw new HttpError(400, 'An element needs a CSS selector.');
        const element = core.createElement(site.id, {
          name: body.name || body.selector,
          selector: body.selector,
          url_pattern: body.url_pattern || '*',
          goal: parseGoal(body.goal),
          control: cleanText(body.control) || null,
        });
        if (cleanText(body.control)) core.queueGenerate(element.id);
        return send(res, 201, elementSummary(element.id));
      }
      if (b === 'review' && method === 'GET') {
        const rows = db.all(
          `SELECT v.*, e.name AS element_name, e.selector, e.url_pattern, json_extract(e.context, '$.path') AS path,
                  (SELECT content FROM variants c WHERE c.element_id = e.id AND c.status = 'control') AS control
             FROM variants v JOIN elements e ON e.id = v.element_id
            WHERE e.site_id = ? AND v.status = 'pending' ORDER BY v.created_at`,
          site.id,
        );
        return send(res, 200, rows);
      }
    }

    if (head === 'elements' && a) {
      const element = need(core.elementById(a), 'Element not found.');

      if (!b && method === 'GET') return send(res, 200, { ...core.report(a), generating: core.isGenerating(a) });
      if (!b && method === 'PATCH') {
        const goal = 'goal' in body ? parseGoal(body.goal) : element.goal_type ? { type: element.goal_type, value: element.goal_value } : null;
        const status = ['active', 'paused'].includes(body.status) && element.status !== 'awaiting' ? body.status : element.status;
        db.run(
          `UPDATE elements SET name = ?, url_pattern = ?, goal_type = ?, goal_value = ?, status = ?,
                  max_arms = ?, holdout = ?, personalize = ? WHERE id = ?`,
          body.name != null ? cleanText(body.name, 80) || element.name : element.name,
          body.url_pattern != null ? cleanText(body.url_pattern, 300) || '*' : element.url_pattern,
          goal ? goal.type : null,
          goal ? goal.value : null,
          status,
          body.max_arms != null ? Math.max(2, Math.min(8, Math.round(Number(body.max_arms)) || 4)) : element.max_arms,
          body.holdout != null ? Math.max(0, Math.min(0.5, Number(body.holdout) || 0)) : element.holdout,
          body.personalize != null ? Number(Boolean(body.personalize)) : element.personalize,
          a,
        );
        if (status !== element.status) core.log(a, status === 'paused' ? 'pause' : 'resume', status === 'paused' ? 'Paused.' : 'Resumed.');
        return send(res, 200, core.report(a));
      }
      if (!b && method === 'DELETE') {
        db.run('DELETE FROM elements WHERE id = ?', a);
        return send(res, 200, { ok: true });
      }
      if (b === 'generate' && method === 'POST') {
        try {
          const added = await core.generate(a, Number(body.count) || 2);
          return send(res, 200, { added });
        } catch (error) {
          core.log(a, 'error', `Could not generate variants: ${error.message}`);
          throw new HttpError(502, error.message);
        }
      }
      if (b === 'evolve' && method === 'POST') return send(res, 200, await core.evolve(a));
      if (b === 'variants' && method === 'POST') {
        const content = cleanText(body.content);
        if (!content) throw new HttpError(400, 'Variant text is empty.');
        const variant = core.addVariant(a, { content, rationale: body.rationale || '', status: 'live', source: 'human' });
        core.log(a, 'add', `Added by hand: “${content}”`);
        return send(res, 201, variant);
      }
    }

    if (head === 'variants' && a) {
      const variant = need(db.get('SELECT * FROM variants WHERE id = ?', a), 'Variant not found.');
      if (b === 'promote' && method === 'POST') {
        const promoted = core.promote(a);
        if (!promoted) throw new HttpError(409, 'Only a live variant can be promoted.');
        return send(res, 200, promoted);
      }
      if (!b && method === 'PATCH') {
        if (body.action) {
          const updated = core.setVariantStatus(a, body.action);
          if (!updated) throw new HttpError(409, `Cannot ${body.action} a variant that is ${variant.status}.`);
          return send(res, 200, updated);
        }
        if (body.content != null) {
          if (variant.status !== 'pending') throw new HttpError(409, 'Only pending variants can be edited.');
          const content = cleanText(body.content);
          if (!content) throw new HttpError(400, 'Variant text is empty.');
          db.run('UPDATE variants SET content = ? WHERE id = ?', content, a);
          return send(res, 200, db.get('SELECT * FROM variants WHERE id = ?', a));
        }
      }
    }

    throw new HttpError(404, 'No such API route.');
  }

  function parseGoal(input) {
    if (!input) return null;
    const goal = typeof input === 'string' ? /^(click|submit|url|event):(.+)$/.exec(input.trim()) : null;
    if (goal) return { type: goal[1], value: goal[2].trim().slice(0, 300) };
    if (typeof input === 'object' && ['click', 'submit', 'url', 'event'].includes(input.type) && input.value) {
      return { type: input.type, value: String(input.value).trim().slice(0, 300) };
    }
    throw new HttpError(400, 'A goal looks like click:#signup, submit:form, url:/thanks or event:signup.');
  }

  /** The visual picker on the customer's site saves an element here. */
  function pick(body) {
    const site = core.siteByKey(body.site);
    if (!site || !site.pick_token || !safeEqual(body.token || '', site.pick_token) || now() > site.pick_expires) {
      throw new HttpError(403, 'This picker link has expired. Open a new one from the dashboard.');
    }
    const control = cleanText(body.text);
    if (!body.selector || !control) throw new HttpError(400, 'Pick an element that contains text.');
    const element = core.createElement(site.id, {
      name: body.name || control.slice(0, 40),
      selector: body.selector,
      url_pattern: cleanText(body.url_pattern, 300) || '*',
      goal: parseGoal(body.goal),
      control,
      context: {
        path: cleanText(body.page?.path, 200),
        title: cleanText(body.page?.title, 200),
        description: cleanText(body.page?.description, 300),
        h1: cleanText(body.page?.h1, 200),
        tag: cleanText(body.tag, 20).toLowerCase(),
        nearby: cleanText(body.nearby, 400),
      },
    });
    core.queueGenerate(element.id);
    return { ok: true, element: element.id };
  }

  // ---------- router ----------
  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const ip = req.socket.remoteAddress || '';

    if (path.startsWith('/v1/')) {
      if (req.method === 'OPTIONS') return send(res, 204, '', CORS);
      if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
      if (limited(ip)) return send(res, 429, { error: 'Too many requests.' }, CORS);
      const body = await readJson(req);
      const meta = { userAgent: req.headers['user-agent'], origin: req.headers.origin };
      if (path === '/v1/decide') return send(res, 200, core.decide(body, meta), { ...CORS, 'cache-control': 'no-store' });
      if (path === '/v1/event') return send(res, 200, core.event(body, meta), CORS);
      if (path === '/v1/pick') {
        try {
          return send(res, 200, pick(body), CORS);
        } catch (error) {
          return send(res, error.status || 500, { error: error.message }, CORS);
        }
      }
      throw new HttpError(404, 'Not found.');
    }

    if (path.startsWith('/api/')) return api(req, res, url);

    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Method not allowed.');
    const jsHeaders = { 'content-type': MIME['.js'], 'cache-control': 'public, max-age=300', ...CORS };
    if (path === '/hc.js') return send(res, 200, snippet, jsHeaders);
    if (path === '/hc-picker.js') return send(res, 200, picker, jsHeaders);
    if (path === '/demo' || path === '/demo/') return send(res, 200, demoPage, { 'content-type': MIME['.html'] });
    if (path === '/healthz') return send(res, 200, { ok: true });

    const file = normalizePath(join(PUBLIC_DIR, path === '/' ? 'index.html' : path));
    if (!file.startsWith(PUBLIC_DIR) || !existsSync(file) || !MIME[extname(file)]) throw new HttpError(404, 'Not found.');
    return send(res, 200, readFileSync(file), { 'content-type': MIME[extname(file)], 'cache-control': 'no-cache' });
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error) => {
      const status = error.status || 500;
      if (status === 500) console.error(error);
      if (!res.headersSent) send(res, status, { error: status === 500 ? 'Internal error.' : error.message });
      else res.end();
    });
  });

  // ---------- the continuous part ----------
  let timer = null;
  const minutes = Number(options.evolveMinutes ?? env.HILLCLIMB_EVOLVE_MINUTES ?? 30);
  if (minutes > 0) {
    timer = setInterval(() => {
      core.evolveAll().catch((error) => console.error('evolve failed:', error.message));
    }, minutes * 60_000);
    timer.unref();
  }

  return {
    server,
    core,
    db,
    adminToken,
    provider,
    close() {
      clearInterval(timer);
      clearInterval(sweep);
      return new Promise((resolve) => server.close(() => resolve(db.close())));
    },
  };
}

// Run directly: start listening.
if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const port = Number(process.env.PORT || 4700);
  const host = process.env.HOST || '127.0.0.1';
  const app = await createApp();
  app.server.listen(port, host, () => {
    const base = `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`;
    console.log(`hillclimb is running`);
    console.log(`  dashboard   ${base}/#token=${app.adminToken}`);
    console.log(`  demo site   ${base}/demo`);
    console.log(`  variants by ${app.provider.name} (${app.provider.model})`);
    if (app.provider.name === 'mock') {
      console.log('  No model configured: using canned rewrites. Set ANTHROPIC_API_KEY, or run Ollama, for real variants.');
    }
  });
}
