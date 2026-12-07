#!/usr/bin/env node
// Sends pretend visitors through a running hillclimb server, using the same
// public endpoints the browser snippet uses. Each variant is given a hidden
// "true" conversion rate, so you can watch whether the bandit finds the good
// ones and whether evolve retires the bad ones.
//
//   node scripts/simulate.js --token <admin token> [--site hc_demo] [--visitors 3000]
//                            [--url http://127.0.0.1:4700] [--evolve-every 1000] [--seed 1]
//
// With --evolve-every N the script also plays the site owner: every N visitors
// it runs evolve and approves whatever the model proposed.

import { mulberry32 } from '../src/bandit.js';

const args = Object.fromEntries(
  process.argv.slice(2).join(' ').split('--').filter(Boolean).map((pair) => {
    const [key, ...rest] = pair.trim().split(/\s+/);
    return [key, rest.join(' ') || 'true'];
  }),
);
const base = (args.url || 'http://127.0.0.1:4700').replace(/\/+$/, '');
const siteKey = args.site || 'hc_demo';
const visitors = Number(args.visitors || 3000);
const evolveEvery = Number(args['evolve-every'] || 0);
const rng = mulberry32(Number(args.seed || 1));
const UA = 'Mozilla/5.0 (hillclimb-simulator) AppleWebKit/537.36 Chrome/130 Safari/537.36';

if (!args.token) {
  console.error('Pass --token <admin token>. The server prints it at startup.');
  process.exit(1);
}

async function admin(method, path, body) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: { authorization: `Bearer ${args.token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${method} ${path}: ${data.error || response.status}`);
  return data;
}
async function visitor(path, body) {
  const response = await fetch(`${base}${path}`, { method: 'POST', headers: { 'user-agent': UA }, body: JSON.stringify(body) });
  if (response.status === 429) throw new Error('Rate limited. Start the server with HILLCLIMB_RATE_LIMIT=0 for simulations.');
  return response.json();
}

// Hidden truth: the baseline converts at 6%; each challenger is somewhere between half and 1.7x that.
const truth = new Map();
function trueRate(variantId, isControl) {
  if (!truth.has(variantId)) truth.set(variantId, isControl ? 0.06 : 0.06 * (0.5 + rng() * 1.2));
  return truth.get(variantId);
}

const sites = await admin('GET', '/sites');
const site = sites.find((s) => s.key === siteKey);
if (!site) throw new Error(`No site with key ${siteKey}. Known: ${sites.map((s) => s.key).join(', ') || 'none'}`);

async function elements() {
  return (await admin('GET', `/sites/${site.id}`)).elements.filter((e) => e.status === 'active');
}
async function approveAll() {
  for (const v of await admin('GET', `/sites/${site.id}/review`)) await admin('PATCH', `/variants/${v.id}`, { action: 'approve' });
}

let list = await elements();
if (!list.length) throw new Error('This site has no active elements. Open its page once with the snippet installed (for the demo: /demo).');
await approveAll();

const segments = ['d:n', 'd:r', 'm:n', 'm:r'];
const run = Math.floor(rng() * 1e9).toString(36);
for (let i = 1; i <= visitors; i++) {
  const vid = `sim${run}${String(i).padStart(8, '0')}`.slice(0, 32);
  const decision = await visitor('/v1/decide', { site: siteKey, vid, url: '/demo', seg: segments[Math.floor(rng() * 4)] });
  const shown = decision.elements || [];
  if (shown.length) {
    await visitor('/v1/event', { site: siteKey, vid, type: 'expose', elements: shown.map((e) => e.id) });
    // A visitor converts on the page as a whole; each element's variant nudges the odds independently.
    const converted = shown.filter((e) => rng() < trueRate(e.variant_id, e.content == null));
    if (converted.length) await visitor('/v1/event', { site: siteKey, vid, type: 'convert', elements: converted.map((e) => e.id) });
  }
  if (evolveEvery && i % evolveEvery === 0 && i < visitors) {
    for (const element of list) {
      const result = await admin('POST', `/elements/${element.id}/evolve`);
      console.log(`after ${i} visitors · ${element.name}: retired ${result.retired.length}, wrote ${result.generated.length}`);
    }
    await approveAll();
    list = await elements();
  }
  if (i % 500 === 0) process.stdout.write(`  ${i}/${visitors} visitors\r`);
}

const pad = (text, width) => String(text).padEnd(width).slice(0, width);
for (const element of await elements()) {
  const report = await admin('GET', `/elements/${element.id}`);
  console.log(`\n${element.name}  (${report.totals.visitors} visitors, ${report.totals.conversions} conversions)`);
  console.log(`  ${pad('variant', 46)} ${pad('status', 9)} ${pad('true', 6)} ${pad('seen', 6)} ${pad('n', 6)} ${pad('traffic', 8)} P(best)`);
  for (const v of report.variants) {
    if (!v.n && v.status !== 'control' && v.status !== 'live') continue;
    const known = truth.has(v.id) || v.status === 'control';
    console.log(
      `  ${pad(v.content, 46)} ${pad(v.status, 9)} ${pad(known ? (trueRate(v.id, v.status === 'control') * 100).toFixed(1) + '%' : '?', 6)} ` +
        `${pad(v.n ? ((v.s / v.n) * 100).toFixed(1) + '%' : '-', 6)} ${pad(v.n, 6)} ${pad(v.stats ? (v.stats.share * 100).toFixed(0) + '%' : '-', 8)} ` +
        `${v.stats ? (v.stats.pBest * 100).toFixed(0) + '%' : '-'}`,
    );
  }
}
