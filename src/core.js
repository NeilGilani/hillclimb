// The optimization loop: assign visitors to variants, count what they do,
// retire what loses, and ask the model for new challengers.

import { analyze, choose, verdict } from './bandit.js';
import { buildPrompt, parseJsonReply, validateVariants } from './generate.js';
import { cleanText, globMatch, id, isBot, now } from './util.js';

const SEGMENTS = new Set(['m:n', 'm:r', 'd:n', 'd:r']);
const GOAL_TYPES = new Set(['click', 'submit', 'url', 'event']);
const MAX_ELEMENTS_PER_SITE = 50;
const STATS_RESYNC_MS = 30_000;

export function createCore({ db, provider, config = {} }) {
  const settings = {
    minExposures: 100, // visitors an arm needs before it can be judged
    pruneBelow: 0.05, // retire a challenger when P(beats control) falls under this
    winAbove: 0.95, // call a winner when P(best) rises over this
    ...config,
  };
  const statsCache = new Map();
  const generating = new Set();

  // ---------- lookups ----------

  const siteByKey = (key) => db.get('SELECT * FROM sites WHERE key = ?', String(key || ''));
  const siteById = (siteId) => db.get('SELECT * FROM sites WHERE id = ?', siteId);
  const elementById = (elementId) => hydrate(db.get('SELECT * FROM elements WHERE id = ?', elementId));
  const variantsOf = (elementId) =>
    db.all('SELECT * FROM variants WHERE element_id = ? ORDER BY created_at, rowid', elementId);

  function hydrate(row) {
    if (!row) return null;
    let context = {};
    try {
      context = JSON.parse(row.context) || {};
    } catch {
      /* keep empty context */
    }
    return { ...row, context };
  }

  /** An element's own goal, or the site default. */
  function goalOf(element, site) {
    if (element.goal_type && element.goal_value) return { type: element.goal_type, value: element.goal_value };
    if (site.goal_type && site.goal_value) return { type: site.goal_type, value: site.goal_value };
    return null;
  }

  function log(elementId, kind, message) {
    db.run('INSERT INTO log (element_id, at, kind, message) VALUES (?, ?, ?, ?)', elementId, now(), kind, message);
  }

  // ---------- stats ----------

  function rawStats(elementId) {
    const cached = statsCache.get(elementId);
    if (cached && now() - cached.at < (settings.statsTtl ?? STATS_RESYNC_MS)) return cached.byVariant;
    const rows = db.all(
      `SELECT variant_id, segment, COUNT(*) AS n, COUNT(converted_at) AS s
         FROM assignments
        WHERE element_id = ? AND exposed_at IS NOT NULL
        GROUP BY variant_id, segment`,
      elementId,
    );
    const byVariant = {};
    for (const row of rows) {
      const entry = (byVariant[row.variant_id] ||= { n: 0, s: 0, segments: {} });
      entry.n += row.n;
      entry.s += row.s;
      entry.segments[row.segment] = { n: row.n, s: row.s };
    }
    statsCache.set(elementId, { at: now(), byVariant });
    return byVariant;
  }

  /**
   * Keep the in-memory counts exact as events arrive, so the bandit always
   * decides on current numbers without re-counting the table per visitor.
   * The counts are re-read from the database every STATS_RESYNC_MS anyway.
   */
  function bump(elementId, variantId, segment, field) {
    const cached = statsCache.get(elementId);
    if (!cached) return;
    const entry = (cached.byVariant[variantId] ||= { n: 0, s: 0, segments: {} });
    const seg = (entry.segments[segment] ||= { n: 0, s: 0 });
    entry[field]++;
    seg[field]++;
  }

  function armsOf(element, variants) {
    const stats = rawStats(element.id);
    return variants
      .filter((v) => v.status === 'control' || v.status === 'live')
      .map((v) => ({
        id: v.id,
        isControl: v.status === 'control',
        content: v.content,
        ...(stats[v.id] || { n: 0, s: 0, segments: {} }),
      }));
  }

  /** Everything the dashboard shows for one element. */
  function report(elementId, { draws = 4000 } = {}) {
    const element = elementById(elementId);
    if (!element) return null;
    const site = siteById(element.site_id);
    const variants = variantsOf(elementId);
    const stats = rawStats(elementId);
    const arms = armsOf(element, variants);
    const analysis = analyze(arms, { draws, holdout: element.holdout });
    const control = variants.find((v) => v.status === 'control');
    const controlStats = control ? analysis.get(control.id) : null;

    let winner = null;
    const rows = variants.map((v) => {
      const running = analysis.get(v.id);
      const raw = stats[v.id] || { n: 0, s: 0, segments: {} };
      const state = running ? verdict(running, controlStats, settings) : null;
      if (state === 'winning' && v.status === 'live') winner = v.id;
      return {
        ...v,
        n: raw.n,
        s: raw.s,
        segments: raw.segments,
        observed: raw.n ? raw.s / raw.n : null,
        stats: running || null,
        verdict: v.status === 'control' ? null : state,
      };
    });

    return {
      element: { ...element, goal: goalOf(element, site), own_goal: Boolean(element.goal_type) },
      site: { id: site.id, name: site.name, key: site.key, domain: site.domain, auto_approve: site.auto_approve },
      variants: rows,
      winner,
      totals: {
        visitors: rows.reduce((sum, r) => sum + r.n, 0),
        conversions: rows.reduce((sum, r) => sum + r.s, 0),
      },
      log: db.all('SELECT at, kind, message FROM log WHERE element_id = ? ORDER BY id DESC LIMIT 40', elementId),
    };
  }

  // ---------- serving ----------

  function allowedOrigin(site, origin) {
    if (!site.domain || !origin) return true;
    try {
      const host = new URL(origin).hostname;
      const want = site.domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '');
      return host === want || host.endsWith(`.${want}`) || host === 'localhost' || host === '127.0.0.1';
    } catch {
      return false;
    }
  }

  /**
   * What should this visitor see on this page?
   * Visitors keep the variant they were first given for as long as it runs.
   */
  function decide({ site: key, vid, url, seg, preview }, { userAgent, origin } = {}) {
    const empty = { elements: [], goals: [], capture: [], known: [], discover: false };
    const site = siteByKey(key);
    if (!site || !allowedOrigin(site, origin)) return empty;
    const path = String(url || '/').slice(0, 500);
    const elements = db.all('SELECT * FROM elements WHERE site_id = ?', site.id).map(hydrate);

    if (preview) {
      const variant = db.get('SELECT * FROM variants WHERE id = ?', String(preview));
      const element = variant && elements.find((e) => e.id === variant.element_id);
      if (!element) return empty;
      return {
        ...empty,
        preview: true,
        elements: [{ id: element.id, selector: element.selector, variant_id: variant.id, content: variant.content }],
      };
    }

    const visitor = typeof vid === 'string' && /^[a-z0-9]{8,40}$/i.test(vid) ? vid : null;
    const bot = isBot(userAgent) || !visitor;
    const segment = SEGMENTS.has(seg) ? seg : '';
    const out = {
      elements: [],
      goals: [],
      capture: [],
      known: elements.map((e) => e.name),
      discover: Boolean(site.auto_discover) && elements.length < MAX_ELEMENTS_PER_SITE,
    };

    for (const element of elements) {
      const onPage = globMatch(element.url_pattern, path);
      if (element.status === 'awaiting' && onPage) {
        out.capture.push({ id: element.id, selector: element.selector });
        continue;
      }
      if (element.status !== 'active') continue;
      const goal = goalOf(element, site);
      if (!goal) continue;
      out.goals.push({ element: element.id, type: goal.type, value: goal.value });
      if (!onPage || bot) continue;

      const arms = armsOf(element, variantsOf(element.id));
      // With nothing to compare against there is no experiment to record.
      if (arms.length < 2) continue;

      const previous = db.get(
        'SELECT variant_id FROM assignments WHERE element_id = ? AND vid = ? ORDER BY assigned_at DESC, rowid DESC LIMIT 1',
        element.id,
        visitor,
      );
      let arm = previous && arms.find((a) => a.id === previous.variant_id);
      if (!arm) {
        arm = choose(arms, { holdout: element.holdout, segment: element.personalize ? segment : null });
        db.run(
          `INSERT INTO assignments (element_id, vid, variant_id, segment, assigned_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (element_id, vid, variant_id) DO UPDATE SET assigned_at = excluded.assigned_at`,
          element.id,
          visitor,
          arm.id,
          segment,
          now(),
        );
      }
      out.elements.push({
        id: element.id,
        selector: element.selector,
        variant_id: arm.id,
        // The control is whatever the page already says: the snippet leaves it alone.
        content: arm.isControl ? null : arm.content,
      });
    }
    return out;
  }

  function currentAssignment(elementId, vid) {
    return db.get(
      'SELECT rowid AS rid, * FROM assignments WHERE element_id = ? AND vid = ? ORDER BY assigned_at DESC, rowid DESC LIMIT 1',
      elementId,
      vid,
    );
  }

  /** Exposures, conversions and element discovery reported by the snippet. */
  function event(body, { userAgent, origin } = {}) {
    const site = siteByKey(body.site);
    if (!site || !allowedOrigin(site, origin)) return { ok: false };

    if (body.type === 'discover') return discover(site, body);

    if (isBot(userAgent) || typeof body.vid !== 'string') return { ok: true };
    const ids = Array.isArray(body.elements) ? body.elements.slice(0, 50).map(String) : [];
    let changed = 0;
    for (const elementId of ids) {
      const owned = db.get('SELECT id FROM elements WHERE id = ? AND site_id = ?', elementId, site.id);
      if (!owned) continue;
      const row = currentAssignment(elementId, body.vid);
      if (!row) continue;
      if (body.type === 'expose' && !row.exposed_at) {
        db.run('UPDATE assignments SET exposed_at = ? WHERE rowid = ?', now(), row.rid);
        bump(elementId, row.variant_id, row.segment, 'n');
        changed++;
      } else if (body.type === 'convert' && row.exposed_at && !row.converted_at) {
        db.run('UPDATE assignments SET converted_at = ? WHERE rowid = ?', now(), row.rid);
        bump(elementId, row.variant_id, row.segment, 's');
        changed++;
      }
    }
    return { ok: true, changed };
  }

  function pageContext(page = {}, item = {}) {
    return {
      path: cleanText(page.path, 200),
      title: cleanText(page.title, 200),
      description: cleanText(page.description, 300),
      h1: cleanText(page.h1, 200),
      tag: cleanText(item.tag, 20).toLowerCase(),
      nearby: cleanText(item.nearby, 400),
    };
  }

  function parseGoal(text) {
    const match = /^(click|submit|url|event):(.+)$/.exec(String(text || '').trim());
    return match ? { type: match[1], value: match[2].trim().slice(0, 300) } : null;
  }

  /**
   * The snippet tells us about elements it found: the original text of an
   * element added by selector in the dashboard, or a new `data-hc` slot.
   */
  function discover(site, body) {
    const items = Array.isArray(body.items) ? body.items.slice(0, 20) : [];
    const created = [];
    for (const item of items) {
      const text = cleanText(item.text);
      if (!text) continue;

      if (item.id) {
        const element = db.get('SELECT * FROM elements WHERE id = ? AND site_id = ?', String(item.id), site.id);
        if (!element || element.status !== 'awaiting') continue;
        db.run(
          "UPDATE elements SET status = 'active', context = ? WHERE id = ?",
          JSON.stringify(pageContext(body.page, item)),
          element.id,
        );
        addVariant(element.id, { content: text, status: 'control', source: 'original' });
        log(element.id, 'found', `Found on ${cleanText(body.page?.path, 200) || 'the site'}: “${text}”`);
        created.push(element.id);
        continue;
      }

      if (!site.auto_discover || !/^[a-z0-9][a-z0-9_-]{0,48}$/i.test(String(item.name || ''))) continue;
      const count = db.get('SELECT COUNT(*) AS c FROM elements WHERE site_id = ?', site.id).c;
      if (count >= MAX_ELEMENTS_PER_SITE) break;
      if (db.get('SELECT id FROM elements WHERE site_id = ? AND name = ?', site.id, item.name)) continue;
      const element = createElement(site.id, {
        name: item.name,
        selector: `[data-hc="${item.name}"]`,
        url_pattern: '*',
        goal: parseGoal(item.goal),
        control: text,
        context: pageContext(body.page, item),
      });
      created.push(element.id);
    }
    for (const elementId of created) queueGenerate(elementId);
    return { ok: true, created: created.length };
  }

  // ---------- editing ----------

  function createSite({ name, domain = '', brand = '' }) {
    const site = { id: id(), key: `hc_${id(16)}`, name: cleanText(name, 80) || 'My site' };
    db.run(
      'INSERT INTO sites (id, key, name, domain, brand, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      site.id,
      site.key,
      site.name,
      cleanText(domain, 200),
      String(brand).slice(0, 4000),
      now(),
    );
    return siteById(site.id);
  }

  function createElement(siteId, { name, selector, url_pattern = '*', goal = null, control = null, context = {} }) {
    const elementId = id();
    const validGoal = goal && GOAL_TYPES.has(goal.type) && goal.value ? goal : null;
    db.run(
      `INSERT INTO elements (id, site_id, name, selector, url_pattern, goal_type, goal_value, status, context, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      elementId,
      siteId,
      cleanText(name, 80) || 'Untitled element',
      String(selector).slice(0, 500),
      cleanText(url_pattern, 300) || '*',
      validGoal ? validGoal.type : null,
      validGoal ? String(validGoal.value).slice(0, 300) : null,
      control ? 'active' : 'awaiting',
      JSON.stringify(context),
      now(),
    );
    if (control) {
      addVariant(elementId, { content: control, status: 'control', source: 'original' });
      log(elementId, 'created', `Started optimizing “${cleanText(control)}”`);
    } else {
      log(elementId, 'created', 'Waiting for the snippet to find this element on the site.');
    }
    return elementById(elementId);
  }

  function addVariant(elementId, { content, rationale = '', status, source, generation = 0 }) {
    const variantId = id();
    db.run(
      `INSERT INTO variants (id, element_id, content, rationale, status, source, generation, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      variantId,
      elementId,
      cleanText(content),
      cleanText(rationale, 300),
      status,
      source,
      generation,
      now(),
    );
    statsCache.delete(elementId);
    return db.get('SELECT * FROM variants WHERE id = ?', variantId);
  }

  function setVariantStatus(variantId, action) {
    const variant = db.get('SELECT * FROM variants WHERE id = ?', variantId);
    if (!variant) return null;
    const transitions = {
      approve: { from: ['pending'], to: 'live', verb: 'Approved' },
      reject: { from: ['pending'], to: 'rejected', verb: 'Rejected' },
      retire: { from: ['live'], to: 'retired', verb: 'Retired by hand' },
      revive: { from: ['retired', 'rejected'], to: 'live', verb: 'Put back in rotation' },
    };
    const step = transitions[action];
    if (!step || !step.from.includes(variant.status)) return null;
    const closed = step.to === 'live' ? null : now();
    db.run('UPDATE variants SET status = ?, closed_at = ?, note = ? WHERE id = ?', step.to, closed, '', variantId);
    statsCache.delete(variant.element_id);
    log(variant.element_id, action, `${step.verb}: “${variant.content}”`);
    return db.get('SELECT * FROM variants WHERE id = ?', variantId);
  }

  /** Make a winning variant the new baseline. Its text should then be shipped in the page itself. */
  function promote(variantId) {
    const variant = db.get('SELECT * FROM variants WHERE id = ?', variantId);
    if (!variant || variant.status !== 'live') return null;
    db.tx(() => {
      db.run(
        "UPDATE variants SET status = 'archived', closed_at = ?, note = 'Replaced as baseline' WHERE element_id = ? AND status = 'control'",
        now(),
        variant.element_id,
      );
      db.run(
        "UPDATE variants SET status = 'retired', closed_at = ?, note = 'Superseded by a promoted winner' WHERE element_id = ? AND status = 'live' AND id != ?",
        now(),
        variant.element_id,
        variantId,
      );
      db.run("UPDATE variants SET status = 'control', closed_at = NULL WHERE id = ?", variantId);
    });
    statsCache.delete(variant.element_id);
    log(variant.element_id, 'promote', `New baseline: “${variant.content}”`);
    queueGenerate(variant.element_id);
    return db.get('SELECT * FROM variants WHERE id = ?', variantId);
  }

  // ---------- generation and evolution ----------

  async function generate(elementId, count) {
    const data = report(elementId, { draws: 2000 });
    if (!data) throw new Error('Element not found.');
    const control = data.variants.find((v) => v.status === 'control');
    if (!control) throw new Error('This element has no baseline text yet.');
    const site = siteById(data.element.site_id);
    const others = data.variants.filter((v) => v.id !== control.id);
    const want = Math.max(1, Math.min(6, count || 1));

    const prompt = buildPrompt({
      site,
      element: data.element,
      control: { content: control.content, stats: control.stats },
      history: others.map((v) => ({
        content: v.content,
        rationale: v.rationale,
        status: v.status,
        stats: v.stats || (v.n ? { n: v.n, rate: v.s / v.n, pBeatsControl: null } : null),
      })),
      count: want,
    });

    const reply = await provider.complete(prompt);
    const fresh = validateVariants(parseJsonReply(reply), {
      control: control.content,
      existing: others.map((v) => v.content),
      count: want,
    });
    if (!fresh.length) throw new Error('The model returned no usable new variants.');

    const generation = Math.max(0, ...data.variants.map((v) => v.generation)) + 1;
    const status = site.auto_approve ? 'live' : 'pending';
    const added = fresh.map((v) => addVariant(elementId, { ...v, status, source: 'ai', generation }));
    log(
      elementId,
      'generate',
      `${provider.name} wrote ${added.length} challenger${added.length === 1 ? '' : 's'}` +
        (site.auto_approve ? ', now live.' : ', waiting for approval.'),
    );
    return added;
  }

  /** Generate in the background; a failure is logged on the element instead of thrown. */
  function queueGenerate(elementId, count) {
    if (generating.has(elementId)) return;
    generating.add(elementId);
    const element = elementById(elementId);
    const open = variantsOf(elementId).filter((v) => ['control', 'live', 'pending'].includes(v.status)).length;
    const want = count || Math.max(0, (element?.max_arms || 4) - open);
    const job = want
      ? generate(elementId, want).catch((error) => log(elementId, 'error', `Could not generate variants: ${error.message}`))
      : Promise.resolve();
    job.finally(() => generating.delete(elementId));
    return job;
  }

  /**
   * One turn of the loop for an element: retire challengers the data has
   * turned against, then refill the empty slots with new ones.
   */
  async function evolve(elementId) {
    const data = report(elementId);
    if (!data || data.element.status !== 'active') return { retired: [], generated: [], winner: null };

    const retired = [];
    for (const v of data.variants) {
      if (v.status !== 'live' || (v.verdict !== 'losing' && v.verdict !== 'outpaced')) continue;
      const note =
        v.verdict === 'losing'
          ? `${(v.stats.pBeatsControl * 100).toFixed(1)}% chance of beating the baseline after ${v.n} visitors`
          : `${(v.stats.pBest * 100).toFixed(1)}% chance of being the best variant after ${v.n} visitors`;
      db.run("UPDATE variants SET status = 'retired', closed_at = ?, note = ? WHERE id = ?", now(), note, v.id);
      log(elementId, 'retire', `Retired “${v.content}”: ${note}.`);
      retired.push(v.id);
    }
    if (retired.length) statsCache.delete(elementId);

    const open = data.variants.filter((v) => ['control', 'live', 'pending'].includes(v.status)).length - retired.length;
    const slots = data.element.max_arms - open;
    let generated = [];
    if (slots > 0 && !generating.has(elementId)) {
      generating.add(elementId);
      try {
        generated = await generate(elementId, slots);
      } catch (error) {
        log(elementId, 'error', `Could not generate variants: ${error.message}`);
      } finally {
        generating.delete(elementId);
      }
    }
    return { retired, generated: generated.map((v) => v.id), winner: data.winner };
  }

  async function evolveAll() {
    const elements = db.all("SELECT id FROM elements WHERE status = 'active'");
    const results = [];
    for (const { id: elementId } of elements) results.push({ element: elementId, ...(await evolve(elementId)) });
    return results;
  }

  return {
    settings,
    provider,
    siteByKey,
    siteById,
    elementById,
    goalOf,
    report,
    decide,
    event,
    createSite,
    createElement,
    addVariant,
    setVariantStatus,
    promote,
    generate,
    queueGenerate,
    evolve,
    evolveAll,
    log,
    isGenerating: (elementId) => generating.has(elementId),
    clearStats: (elementId) => statsCache.delete(elementId),
  };
}
