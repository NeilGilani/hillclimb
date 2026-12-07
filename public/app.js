// hillclimb dashboard. No framework, no build step.
// All text is written with textContent, so variant copy can never run as markup.

const app = document.getElementById('app');
const crumbs = document.getElementById('crumbs');
const providerChip = document.getElementById('provider');
const toastEl = document.getElementById('toast');

let token = '';
try {
  token = localStorage.getItem('hc_token') || '';
} catch {
  /* storage blocked: the token just lives for this page load */
}
let appState = null;
let refreshTimer = null;

// ---------- tiny DOM helper ----------
function h(tag, props, ...children) {
  const node = tag === 'svg' || props?.svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false || key === 'svg') continue;
    if (key === 'class') node.setAttribute('class', value);
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && !(node instanceof SVGElement)) node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}
const s = (tag, props, ...children) => h(tag, { ...props, svg: true }, ...children);
/** Replace the page content, skipping the false/null left behind by `condition && node`. */
const mount = (...nodes) => app.replaceChildren(...nodes.flat().filter((node) => node != null && node !== false));

// ---------- formatting ----------
const int = (n) => Number(n || 0).toLocaleString('en-US');
const pct = (x, digits = 1) => (x == null ? '–' : `${(x * 100).toFixed(digits)}%`);
const signedPct = (x) => (x == null ? '–' : `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(0)}%`);
function ago(ms) {
  const seconds = Math.max(0, (Date.now() - ms) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
const goalText = (goal) =>
  goal ? { click: 'Click on', submit: 'Form submit on', url: 'Visit to', event: 'Event' }[goal.type] + ' ' + goal.value : 'No conversion set';
const goalString = (goal) => (goal ? `${goal.type}:${goal.value}` : '');

function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

// ---------- API ----------
async function api(method, path, body) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401) {
    token = '';
    renderLogin('That token was not accepted.');
    throw new Error('unauthorized');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

/** Run an action from a button: disable it, show failures, then redraw. */
async function act(button, fn, done) {
  const label = button.textContent;
  button.disabled = true;
  try {
    await fn();
    if (done) toast(done);
    await route({ quiet: true });
  } catch (error) {
    if (error.message !== 'unauthorized') toast(error.message);
    button.disabled = false;
    button.textContent = label;
  }
}

// ---------- routing ----------
function setCrumbs(items) {
  crumbs.replaceChildren();
  items.forEach((item, i) => {
    if (i) crumbs.append(' / ');
    crumbs.append(item.href ? h('a', { href: item.href }, item.label) : h('span', {}, item.label));
  });
}

async function route({ quiet = false } = {}) {
  clearInterval(refreshTimer);
  if (!token) return renderLogin();
  const [, view, id] = (location.hash || '#/').split('/');
  try {
    if (!appState) {
      appState = await api('GET', '/state');
      const { name, model } = appState.provider;
      providerChip.hidden = false;
      providerChip.textContent = name === 'mock' ? 'No AI model connected' : `Variants by ${name} · ${model}`;
      providerChip.classList.toggle('warn', name === 'mock');
    }
    if (view === 'site' && id) await renderSite(id);
    else if (view === 'element' && id) await renderElement(id);
    else await renderSites();
  } catch (error) {
    if (error.message === 'unauthorized') return;
    if (!quiet) mount(h('div', { class: 'card empty' }, error.message, ' ', h('a', { href: '#/' }, 'Back to sites')));
  }
  // Keep numbers current while the tab is visible.
  refreshTimer = setInterval(() => {
    const busy = document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
    if (!document.hidden && !busy && !document.querySelector('details.keep[open]')) route({ quiet: true });
  }, 6000);
}

function renderLogin(message) {
  clearInterval(refreshTimer);
  setCrumbs([]);
  providerChip.hidden = true;
  const input = h('input', { type: 'password', id: 'token', autocomplete: 'off', placeholder: 'Admin token' });
  const submit = () => {
    token = input.value.trim();
    try {
      localStorage.setItem('hc_token', token);
    } catch {
      /* fine */
    }
    route();
  };
  input.addEventListener('keydown', (event) => event.key === 'Enter' && submit());
  mount(
    h('div', { class: 'card login' },
      h('h2', {}, 'Sign in'),
      h('p', { class: 'sub' }, 'Paste the admin token. The server prints it when it starts, and stores it in data/admin-token.'),
      message && h('p', { class: 'small', style: 'color: var(--warn-ink)' }, message),
      h('div', { class: 'field' }, h('label', { for: 'token' }, 'Admin token'), input),
      h('button', { class: 'primary', onclick: submit }, 'Open dashboard'),
    ),
  );
  input.focus();
}

// ---------- sites ----------
async function renderSites() {
  const sites = await api('GET', '/sites');
  setCrumbs([{ label: 'Sites' }]);
  const name = h('input', { type: 'text', id: 'new-site', placeholder: 'Acme marketing site' });
  const domain = h('input', { type: 'text', id: 'new-domain', placeholder: 'acme.com' });
  const create = h('button', { class: 'primary', onclick: () => act(create, async () => {
    const site = await api('POST', '/sites', { name: name.value, domain: domain.value });
    location.hash = `#/site/${site.id}`;
  }) }, 'Add site');

  mount(
    h('div', { class: 'head' }, h('div', {}, h('h1', {}, 'Sites'), h('div', { class: 'sub' }, 'Each site gets one snippet and its own set of elements to optimize.'))),
    appState.provider.name === 'mock' && h('div', { class: 'card banner warn' },
      'No AI model is connected, so new variants are canned rewrites meant only for trying things out. Set ANTHROPIC_API_KEY or run Ollama, then restart the server.'),
    sites.length
      ? h('div', { class: 'grid', style: 'margin-bottom: 18px' }, sites.map((site) =>
          h('a', { class: 'card', href: `#/site/${site.id}` },
            h('h2', {}, site.name),
            h('div', { class: 'sub small' }, site.domain || 'No domain set'),
            h('div', { class: 'row small', style: 'margin-top: 12px' },
              h('span', {}, `${int(site.elements)} element${site.elements === 1 ? '' : 's'}`),
              h('span', { class: 'muted' }, '·'),
              h('span', {}, `${int(site.visitors)} visitors`),
              site.pending ? h('span', { class: 'tag lead' }, `${site.pending} to review`) : null,
            ),
          )))
      : null,
    h('div', { class: 'card' },
      h('h2', {}, 'Add a site'),
      h('div', { class: 'fields' },
        h('div', { class: 'field' }, h('label', { for: 'new-site' }, 'Name'), name),
        h('div', { class: 'field' }, h('label', { for: 'new-domain' }, 'Domain (optional)'), domain),
      ),
      create,
    ),
  );
}

/** Where the site's pages live, so we can link to previews and the picker. */
function siteBase(site) {
  if (site.domain) return /^https?:\/\//.test(site.domain) ? site.domain.replace(/\/+$/, '') : `https://${site.domain}`;
  if (site.key === 'hc_demo') return location.origin;
  return null;
}

async function renderSite(id) {
  const [{ site, elements }, review] = await Promise.all([api('GET', `/sites/${id}`), api('GET', `/sites/${id}/review`)]);
  setCrumbs([{ label: 'Sites', href: '#/' }, { label: site.name }]);
  const base = siteBase(site);
  const origin = appState.origin || location.origin;
  const snippet = `<script src="${origin}/hc.js" data-site="${site.key}"></script>`;

  // Review queue
  const reviewCard = review.length
    ? h('div', { class: 'card flush' },
        h('div', { style: 'padding: 16px 20px 4px' }, h('h2', {}, `Waiting for your approval (${review.length})`)),
        h('div', { class: 'scroll' }, h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Proposed text'), h('th', {}, 'Replaces'), h('th', {}, ''))),
          h('tbody', {}, review.map((v) => h('tr', {},
            h('td', { class: 'copy' }, h('div', { class: 'text' }, v.content), v.rationale && h('div', { class: 'why' }, v.rationale)),
            h('td', { class: 'copy' }, h('div', {}, v.control), h('div', { class: 'why' }, h('a', { href: `#/element/${v.element_id}` }, v.element_name))),
            h('td', {}, variantActions(v, { base, path: v.path || (v.url_pattern.includes('*') ? '/' : v.url_pattern) })),
          ))),
        )),
      )
    : null;

  // Elements
  const elementsCard = h('div', { class: 'card flush' },
    elements.length
      ? h('div', { class: 'scroll' }, h('table', {},
          h('thead', {}, h('tr', {}, h('th', {}, 'Element'), h('th', {}, 'Conversion'), h('th', { class: 'num' }, 'Visitors'), h('th', { class: 'num' }, 'Running'), h('th', {}, 'Best challenger so far'))),
          h('tbody', {}, elements.map((e) => h('tr', { class: 'link', onclick: () => (location.hash = `#/element/${e.id}`) },
            h('td', { class: 'copy' },
              h('a', { class: 'text', href: `#/element/${e.id}`, style: 'color: inherit; text-decoration: none' }, e.name),
              h('div', { class: 'why' }, e.control ? `“${e.control}”` : 'Waiting for the snippet to find it'),
              h('div', { class: 'tags' },
                e.status !== 'active' && h('span', { class: 'tag' }, e.status === 'awaiting' ? 'Not found yet' : 'Paused'),
                e.winner && h('span', { class: 'tag lead' }, 'Winner found'),
                e.pending ? h('span', { class: 'tag' }, `${e.pending} to review`) : null,
                e.generating && h('span', { class: 'tag' }, 'Writing variants…'),
              )),
            h('td', { class: 'small' }, goalText(e.goal)),
            h('td', { class: 'num' }, int(e.visitors)),
            h('td', { class: 'num' }, e.live),
            h('td', { class: 'small' }, e.best
              ? [h('div', {}, `“${e.best.content}”`), h('div', { class: 'muted' }, `${signedPct(e.best.lift)} vs baseline · ${pct(e.best.pBeatsControl, 0)} likely better`)]
              : h('span', { class: 'muted' }, 'Not enough data yet')),
          ))),
        ))
      : h('div', { class: 'empty' }, 'No elements yet. Install the snippet, then mark text with data-hc or pick it on the page.'),
  );

  // Add an element
  const pickPath = h('input', { type: 'text', id: 'pick-path', value: site.key === 'hc_demo' ? '/demo' : '/' });
  const pickButton = h('button', { class: 'primary', disabled: !base, onclick: () => act(pickButton, async () => {
    const { token: pickToken } = await api('POST', `/sites/${id}/pick-token`);
    window.open(`${base}${pickPath.value.startsWith('/') ? '' : '/'}${pickPath.value}#hc-pick=${pickToken}`, '_blank', 'noopener');
  }) }, 'Pick on the page');
  const selName = h('input', { type: 'text', id: 'sel-name', placeholder: 'Pricing headline' });
  const selSelector = h('input', { type: 'text', id: 'sel-selector', placeholder: '.pricing h1' });
  const selUrl = h('input', { type: 'text', id: 'sel-url', placeholder: '/pricing*', value: '*' });
  const selGoal = h('input', { type: 'text', id: 'sel-goal', placeholder: 'click:#signup' });
  const selAdd = h('button', { onclick: () => act(selAdd, () => api('POST', `/sites/${id}/elements`, {
    name: selName.value, selector: selSelector.value, url_pattern: selUrl.value, goal: selGoal.value || null,
  }), 'Added. It starts once the snippet finds it on the page.') }, 'Add element');

  const addCard = h('div', { class: 'card' },
    h('h2', {}, 'Add an element'),
    h('p', { class: 'sub' }, 'Three ways. All need the snippet installed first.'),
    h('p', {}, h('b', {}, '1. In your HTML. '), 'Add ', h('code', {}, 'data-hc="a-name"'), ' to any text element. It shows up here the next time someone loads the page.'),
    h('p', {}, h('b', {}, '2. On the page. '), 'Open your site with a picker and click the text, then click what counts as a conversion.'),
    h('div', { class: 'row', style: 'margin-bottom: 14px' },
      h('div', { style: 'flex: 1; min-width: 160px; max-width: 280px' }, h('label', { for: 'pick-path' }, 'Page path'), pickPath),
      h('div', { style: 'align-self: flex-end' }, pickButton),
      !base && h('span', { class: 'hint', style: 'align-self: flex-end' }, 'Set the site domain in settings first.'),
    ),
    h('details', { class: 'keep' },
      h('summary', {}, '3. By CSS selector'),
      h('div', { class: 'fields' },
        h('div', { class: 'field' }, h('label', { for: 'sel-name' }, 'Name'), selName),
        h('div', { class: 'field' }, h('label', { for: 'sel-selector' }, 'CSS selector'), selSelector),
        h('div', { class: 'field' }, h('label', { for: 'sel-url' }, 'Pages (path, * matches anything)'), selUrl),
        h('div', { class: 'field' }, h('label', { for: 'sel-goal' }, 'Conversion (blank = site default)'), selGoal),
      ),
      selAdd,
    ),
  );

  // Install
  const installCard = h('div', { class: 'card' },
    h('h2', {}, 'Install'),
    h('p', { class: 'sub' }, 'Paste this in the <head> of every page, before other scripts, without async or defer.'),
    h('pre', { class: 'code' }, snippet),
    h('div', { class: 'row' },
      h('button', { onclick: () => navigator.clipboard.writeText(snippet).then(() => toast('Copied')) }, 'Copy snippet'),
      site.key === 'hc_demo' && h('a', { class: 'btn', href: '/demo', target: '_blank', rel: 'noopener' }, 'Open the demo page'),
    ),
  );

  // Settings
  const fName = h('input', { type: 'text', id: 'set-name', value: site.name });
  const fDomain = h('input', { type: 'text', id: 'set-domain', value: site.domain, placeholder: 'acme.com' });
  const fGoal = h('input', { type: 'text', id: 'set-goal', value: goalString(site.goal_type && { type: site.goal_type, value: site.goal_value }), placeholder: 'click:#signup' });
  const fBrand = h('textarea', { id: 'set-brand', placeholder: 'Who the audience is, how the brand sounds, and facts the AI is allowed to state (plans, guarantees, numbers).' });
  fBrand.value = site.brand;
  const fAuto = h('input', { type: 'checkbox', checked: Boolean(site.auto_approve) });
  const fDiscover = h('input', { type: 'checkbox', checked: Boolean(site.auto_discover) });
  const save = h('button', { class: 'primary', onclick: () => act(save, () => api('PATCH', `/sites/${id}`, {
    name: fName.value, domain: fDomain.value, goal: fGoal.value || null, brand: fBrand.value,
    auto_approve: fAuto.checked, auto_discover: fDiscover.checked,
  }), 'Saved') }, 'Save settings');
  const remove = h('button', { class: 'quiet', onclick: () => {
    if (!confirm(`Delete “${site.name}” and all its experiment data? This cannot be undone.`)) return;
    act(remove, async () => { await api('DELETE', `/sites/${id}`); location.hash = '#/'; });
  } }, 'Delete site');

  const settingsCard = h('div', { class: 'card' },
    h('h2', {}, 'Settings'),
    h('div', { class: 'fields' },
      h('div', { class: 'field' }, h('label', { for: 'set-name' }, 'Name'), fName),
      h('div', { class: 'field' }, h('label', { for: 'set-domain' }, 'Domain'), fDomain,
        h('div', { class: 'hint' }, 'When set, the snippet is only accepted from this domain.')),
      h('div', { class: 'field' }, h('label', { for: 'set-goal' }, 'Default conversion'), fGoal,
        h('div', { class: 'hint' }, 'click:#signup · submit:form.lead · url:/thanks · event:signup')),
    ),
    h('div', { class: 'field' }, h('label', { for: 'set-brand' }, 'Brand notes for the AI'), fBrand),
    h('label', { class: 'check' }, fAuto, h('span', {}, 'Put AI variants live without my approval', h('div', { class: 'hint' }, 'Off by default. With it on, visitors see copy nobody has read.'))),
    h('label', { class: 'check' }, fDiscover, h('span', {}, 'Add elements marked with data-hc automatically')),
    h('div', { class: 'row' }, save, h('span', { class: 'spacer' }), remove),
  );

  mount(
    h('div', { class: 'head' }, h('div', {}, h('h1', {}, site.name), h('div', { class: 'sub' }, site.domain || 'No domain set'))),
    h('div', { class: 'tiles' },
      tile('Elements', int(site.elements)),
      tile('Visitors in experiments', int(site.visitors)),
      tile('Conversions', int(site.conversions)),
      tile('Waiting for approval', int(site.pending)),
    ),
    reviewCard,
    elementsCard,
    addCard,
    installCard,
    settingsCard,
  );
}

function tile(label, value, detail) {
  return h('div', { class: 'tile' }, h('div', { class: 'k' }, label), h('div', { class: 'v' }, value), detail && h('div', { class: 'd' }, detail));
}

// ---------- variants ----------
function variantActions(v, { base, path, isWinner }) {
  const preview = base && path ? h('a', { class: 'btn', href: `${base}${path}#hc-preview=${v.id}`, target: '_blank', rel: 'noopener' }, 'Preview') : null;
  const patch = (action, done) => (event) => act(event.currentTarget, () => api('PATCH', `/variants/${v.id}`, { action }), done);
  const buttons = [];
  if (v.status === 'pending') {
    buttons.push(
      h('button', { class: 'primary', onclick: patch('approve', 'Live') }, 'Approve'),
      h('button', { onclick: (event) => {
        const next = prompt('Edit the text before approving:', v.content);
        if (next && next.trim() && next.trim() !== v.content) act(event.currentTarget, () => api('PATCH', `/variants/${v.id}`, { content: next }), 'Updated');
      } }, 'Edit'),
      h('button', { class: 'quiet', onclick: patch('reject') }, 'Reject'),
    );
  } else if (v.status === 'live') {
    buttons.push(
      h('button', { class: isWinner ? 'primary' : '', onclick: (event) => {
        if (!confirm(`Make “${v.content}” the new baseline? Other running variants are retired and new challengers are written against it.`)) return;
        act(event.currentTarget, () => api('POST', `/variants/${v.id}/promote`), 'Promoted');
      } }, 'Promote'),
      h('button', { class: 'quiet', onclick: patch('retire') }, 'Retire'),
    );
  } else if (v.status === 'retired' || v.status === 'rejected') {
    buttons.push(h('button', { class: 'quiet', onclick: patch('revive', 'Back in rotation') }, 'Put back'));
  }
  if (preview && v.status !== 'control') buttons.push(preview);
  return h('div', { class: 'actions' }, buttons);
}

/** One row of the interval plot: 95% interval as a line, the estimate as a dot, the baseline as a dashed reference. */
function intervalPlot(stats, { max, reference, isBase }) {
  const W = 190;
  const H = 26;
  const pad = 6;
  const x = (value) => pad + (Math.min(value, max) / max) * (W - pad * 2);
  return h('div', {
    class: 'tip', tabindex: 0,
    'data-tip': `Conversion rate ${pct(stats.rate)}\n95% likely between ${pct(stats.rateLo)} and ${pct(stats.rateHi)}`,
  },
    s('svg', { class: 'plot', width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Conversion rate ${pct(stats.rate)}, 95% interval ${pct(stats.rateLo)} to ${pct(stats.rateHi)}` },
      s('line', { class: 'axis', x1: pad, x2: W - pad, y1: H - 1, y2: H - 1 }),
      reference != null && s('line', { class: 'ref', x1: x(reference), x2: x(reference), y1: 0, y2: H }),
      s('g', { class: isBase ? 'base' : '' },
        s('line', { class: 'ci', x1: x(stats.rateLo), x2: x(stats.rateHi), y1: H / 2, y2: H / 2 }),
        s('circle', { class: 'dot', cx: x(stats.rate), cy: H / 2, r: 5 }),
      ),
    ),
  );
}

async function renderElement(id) {
  const data = await api('GET', `/elements/${id}`);
  const { element, site, variants, winner, totals, log } = data;
  setCrumbs([{ label: 'Sites', href: '#/' }, { label: site.name, href: `#/site/${site.id}` }, { label: element.name }]);
  const base = siteBase(site);
  const path = element.context.path || (element.url_pattern.includes('*') ? '/' : element.url_pattern);

  const running = variants.filter((v) => v.stats);
  const pending = variants.filter((v) => v.status === 'pending');
  const closed = variants.filter((v) => ['retired', 'rejected', 'archived'].includes(v.status));
  const control = variants.find((v) => v.status === 'control');
  const max = Math.max(0.02, ...running.map((v) => v.stats.rateHi)) * 1.08;
  const winnerRow = variants.find((v) => v.id === winner);

  const tags = (v) => h('div', { class: 'tags' },
    v.status === 'control' && h('span', { class: 'tag base' }, 'Baseline'),
    v.id === winner && h('span', { class: 'tag lead' }, 'Winner'),
    v.status === 'pending' && h('span', { class: 'tag' }, 'Needs approval'),
    v.verdict === 'learning' && v.status === 'live' && h('span', { class: 'tag' }, 'Still learning'),
    (v.verdict === 'losing' || v.verdict === 'outpaced') && v.status === 'live' && h('span', { class: 'tag' }, 'Will be retired on the next evolve'),
    h('span', { class: 'tag' }, v.source === 'ai' ? `AI · round ${v.generation}` : v.source === 'human' ? 'Written by you' : 'Original'),
  );

  const runningTable = h('div', { class: 'card flush' },
    h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {},
        h('th', {}, 'Variant'),
        h('th', { class: 'num' }, 'Visitors'),
        h('th', { class: 'num' }, 'Conversions'),
        h('th', {}, 'Conversion rate', h('div', { class: 'axis-labels', style: 'width: 190px; padding: 2px 6px 0' }, h('span', {}, '0%'), h('span', {}, pct(max / 2)), h('span', {}, pct(max)))),
        h('th', { class: 'num' }, 'vs baseline'),
        h('th', { class: 'num' }, 'Traffic'),
        h('th', {}, ''),
      )),
      h('tbody', {}, [...running, ...pending].map((v) => {
        const isBase = v.status === 'control';
        const st = v.stats;
        return h('tr', {},
          h('td', { class: 'copy' }, h('div', { class: 'text' }, v.content), v.rationale && h('div', { class: 'why' }, v.rationale), tags(v)),
          h('td', { class: 'num' }, st ? int(v.n) : '–'),
          h('td', { class: 'num' }, st ? int(v.s) : '–'),
          h('td', {}, st
            ? h('div', { class: 'row', style: 'flex-wrap: nowrap' },
                intervalPlot(st, { max, reference: control && control.stats ? control.stats.rate : null, isBase }),
                h('span', { class: 'small', style: 'font-variant-numeric: tabular-nums' }, v.n ? pct(v.observed) : '–'))
            : h('span', { class: 'muted small' }, 'Not running yet')),
          h('td', { class: 'num' }, st && !isBase && v.n
            ? [h('div', {}, signedPct(st.lift)), h('div', { class: 'small muted' }, `${signedPct(st.liftLo)} to ${signedPct(st.liftHi)}`), h('div', { class: 'small muted' }, `${pct(st.pBeatsControl, 0)} likely better`)]
            : h('span', { class: 'muted' }, '–')),
          h('td', { class: 'num' }, st
            ? h('div', { class: `share ${isBase ? 'base' : ''}` }, h('div', { class: 'bar' }, h('i', { style: `width: ${Math.round(st.share * 100)}%` })), pct(st.share, 0))
            : '–'),
          h('td', {}, variantActions(v, { base, path, isWinner: v.id === winner })),
        );
      })),
    )),
  );

  // Actions
  const generate = h('button', { onclick: () => act(generate, async () => {
    generate.textContent = 'Writing…';
    await api('POST', `/elements/${id}/generate`, { count: 2 });
  }, 'New challengers are ready') }, 'Write 2 new challengers');
  const evolve = h('button', { class: 'primary', onclick: () => act(evolve, async () => {
    evolve.textContent = 'Evolving…';
    const result = await api('POST', `/elements/${id}/evolve`);
    toast(`Retired ${result.retired.length}, wrote ${result.generated.length} new`);
  }) }, 'Evolve now');
  const own = h('input', { type: 'text', id: 'own', placeholder: 'Write your own variant' });
  const addOwn = h('button', { onclick: () => act(addOwn, () => api('POST', `/elements/${id}/variants`, { content: own.value }), 'Live') }, 'Add');
  const pause = h('button', { class: 'quiet', onclick: () => act(pause, () => api('PATCH', `/elements/${id}`, { status: element.status === 'paused' ? 'active' : 'paused' })) },
    element.status === 'paused' ? 'Resume' : 'Pause');

  // Settings
  const fName = h('input', { type: 'text', id: 'el-name', value: element.name });
  const fUrl = h('input', { type: 'text', id: 'el-url', value: element.url_pattern });
  const fGoal = h('input', { type: 'text', id: 'el-goal', value: element.own_goal ? goalString(element.goal) : '', placeholder: `Site default${element.goal && !element.own_goal ? ` (${goalString(element.goal)})` : ''}` });
  const fArms = h('input', { type: 'number', id: 'el-arms', min: 2, max: 8, value: element.max_arms });
  const fHold = h('input', { type: 'number', id: 'el-hold', min: 0, max: 50, step: 1, value: Math.round(element.holdout * 100) });
  const fPers = h('input', { type: 'checkbox', checked: Boolean(element.personalize) });
  const saveEl = h('button', { onclick: () => act(saveEl, () => api('PATCH', `/elements/${id}`, {
    name: fName.value, url_pattern: fUrl.value, goal: fGoal.value || null,
    max_arms: Number(fArms.value), holdout: Number(fHold.value) / 100, personalize: fPers.checked,
  }), 'Saved') }, 'Save');
  const removeEl = h('button', { class: 'quiet', onclick: () => {
    if (!confirm(`Delete “${element.name}” and its experiment data? This cannot be undone.`)) return;
    act(removeEl, async () => { await api('DELETE', `/elements/${id}`); location.hash = `#/site/${site.id}`; });
  } }, 'Delete element');

  const segmentNames = { 'd:n': 'Desktop, new', 'd:r': 'Desktop, returning', 'm:n': 'Mobile, new', 'm:r': 'Mobile, returning' };
  const segmentRows = running.flatMap((v) => Object.entries(v.segments || {}).filter(([name]) => segmentNames[name]).map(([name, seg]) =>
    h('tr', {}, h('td', {}, v.content), h('td', {}, segmentNames[name]), h('td', { class: 'num' }, int(seg.n)), h('td', { class: 'num' }, int(seg.s)), h('td', { class: 'num' }, seg.n ? pct(seg.s / seg.n) : '–'))));

  mount(
    h('div', { class: 'head' },
      h('div', {},
        h('h1', {}, element.name),
        h('div', { class: 'sub' }, h('code', {}, element.selector), ' on ', h('code', {}, element.url_pattern), ' · ', goalText(element.goal))),
      h('div', { class: 'row' }, pause),
    ),
    element.status === 'awaiting' && h('div', { class: 'card banner warn' }, 'The snippet has not found this element on the site yet. Load a page it appears on, with the snippet installed.'),
    element.status === 'paused' && h('div', { class: 'card banner warn' }, 'Paused: every visitor sees the page as it is.'),
    !element.goal && h('div', { class: 'card banner warn' }, 'No conversion is set for this element or the site, so nothing is being served. Add one in settings below.'),
    winnerRow && h('div', { class: 'card banner' },
      h('div', { style: 'flex: 1; min-width: 240px' },
        h('b', {}, `“${winnerRow.content}” is winning. `),
        `${pct(winnerRow.stats.pBest, 0)} likely the best variant, ${signedPct(winnerRow.stats.lift)} over the baseline (${signedPct(winnerRow.stats.liftLo)} to ${signedPct(winnerRow.stats.liftHi)}). Promote it, then put that text in your page.`),
    ),
    h('div', { class: 'tiles' },
      tile('Visitors', int(totals.visitors)),
      tile('Conversions', int(totals.conversions), totals.visitors ? `${pct(totals.conversions / totals.visitors)} overall` : null),
      tile('Running', String(running.length), `of ${element.max_arms} slots, baseline included`),
      tile('Tried so far', String(variants.length - 1), `${closed.length} retired or rejected`),
    ),
    control ? runningTable : null,
    control && h('div', { class: 'card' },
      h('div', { class: 'row' }, evolve, generate, h('span', { class: 'spacer' }),
        h('div', { style: 'flex: 2; min-width: 200px; max-width: 380px' }, h('label', { for: 'own', style: 'position: absolute; left: -9999px' }, 'Your own variant'), own), addOwn),
      h('div', { class: 'hint', style: 'margin-top: 10px' },
        `Evolve retires challengers that are very unlikely to win and writes new ones from what the results show. It also runs on its own on a timer. ${data.generating ? 'Variants are being written right now.' : ''}`),
    ),
    closed.length ? h('div', { class: 'card' }, h('details', { class: 'keep' },
      h('summary', {}, `Retired and rejected (${closed.length})`),
      h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Variant'), h('th', { class: 'num' }, 'Visitors'), h('th', { class: 'num' }, 'Rate'), h('th', {}, 'Why'), h('th', {}, ''))),
        h('tbody', {}, closed.map((v) => h('tr', {},
          h('td', { class: 'copy' }, h('div', { class: 'text' }, v.content), v.rationale && h('div', { class: 'why' }, v.rationale)),
          h('td', { class: 'num' }, int(v.n)),
          h('td', { class: 'num' }, v.n ? pct(v.observed) : '–'),
          h('td', { class: 'small' }, v.note || (v.status === 'rejected' ? 'Rejected in review' : v.status === 'archived' ? 'Earlier baseline' : 'Retired by hand')),
          h('td', {}, variantActions(v, { base, path })),
        ))),
      )),
    )) : null,
    segmentRows.length ? h('div', { class: 'card' }, h('details', { class: 'keep' },
      h('summary', {}, 'By audience segment'),
      h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Variant'), h('th', {}, 'Segment'), h('th', { class: 'num' }, 'Visitors'), h('th', { class: 'num' }, 'Conversions'), h('th', { class: 'num' }, 'Rate'))),
        h('tbody', {}, segmentRows),
      )),
    )) : null,
    h('div', { class: 'card' }, h('details', { class: 'keep' },
      h('summary', {}, 'Element settings'),
      h('div', { class: 'fields' },
        h('div', { class: 'field' }, h('label', { for: 'el-name' }, 'Name'), fName),
        h('div', { class: 'field' }, h('label', { for: 'el-url' }, 'Pages (path, * matches anything)'), fUrl),
        h('div', { class: 'field' }, h('label', { for: 'el-goal' }, 'Conversion'), fGoal),
        h('div', { class: 'field' }, h('label', { for: 'el-arms' }, 'Variants running at once, baseline included'), fArms),
        h('div', { class: 'field' }, h('label', { for: 'el-hold' }, 'Traffic always kept on the baseline (%)'), fHold),
      ),
      h('label', { class: 'check' }, fPers, h('span', {}, 'Personalize by segment', h('div', { class: 'hint' }, 'Lets mobile and desktop, new and returning visitors each settle on their own best variant. Needs more traffic.'))),
      h('div', { class: 'row' }, saveEl, h('span', { class: 'spacer' }), removeEl),
    )),
    h('div', { class: 'card' },
      h('h2', {}, 'Activity'),
      log.length
        ? h('ul', { class: 'log' }, log.map((entry) => h('li', {}, h('time', {}, ago(entry.at)), h('span', { class: entry.kind === 'error' ? 'error' : '' }, entry.message))))
        : h('div', { class: 'muted' }, 'Nothing yet.'),
    ),
  );
}

// ---------- start ----------
const handoff = /token=([a-z0-9]+)/i.exec(location.hash);
if (handoff) {
  token = handoff[1];
  try {
    localStorage.setItem('hc_token', token);
  } catch {
    /* fine */
  }
  history.replaceState(null, '', location.pathname + '#/');
}
window.addEventListener('hashchange', () => route());
route();
