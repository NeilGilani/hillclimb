# hillclimb

Two open-source tools for websites built with AI.

- **`startup-site-design`** is a skill for coding agents that makes landing pages which do not look generated. Site: https://startup-site-design.pages.dev
- **hillclimb** is a small self-hosted server that tests AI-written copy on live traffic and keeps what converts.

## startup-site-design

```bash
npx skills add NeilGilani/hillclimb --skill startup-site-design
```

That uses the [`skills`](https://github.com/vercel-labs/skills) CLI. Add `-a claude-code`, `-a cursor` or `-a codex` to install for one agent, and `-g` to install globally. Or copy `skills/startup-site-design/` into your agent's skills folder by hand.

It carries seven complete design directions, each measured from a site picked by hand as good, and the agent chooses which one to go after. The skill carries:

- the method, in six steps (`SKILL.md`)
- seven directions with the first screen measured (positions, type sizes, weights, radii), the page outline and what makes each one finished (`references/directions/`)
- tested code to make the pictures: live rendered 3D with painted surfaces, sun and sky light, reflections and a film-like grade, for glass forms, product shots and open sea (`assets/gl.js`); lit forms printed as dots, squares, dither, engraving lines or characters (`assets/tone.js`); hairline drawings (`assets/line.js`); two-ink print; pixel scenes (`references/worlds/`)
- how to choose between the seven (`references/examples.md`)
- for each direction, the pictures every section needs and the motion measured from the real site (`assets/motion.js`)
- how to write the words so they sound like a person, and `scripts/copy.py`, which prints a page's words in reading order and flags the phrases that sound generated (`references/copy.md`)
- a clean-up pass: a list of 801 stock parts (`references/slop-patterns.md`) and `scripts/slop.py`, which opens any page, a file or a live URL, and reports which of 51 of them are on it
- `scripts/render.py`, which screenshots a page at desktop and phone width so the agent can look at what it made

```bash
python3 skills/startup-site-design/scripts/slop.py page.html https://example.com
```

The scripts need Python, the `playwright` package and Chrome or Chromium.

### Counting installs

```bash
./scripts/installs.sh
```

prints three numbers, because no single one is complete:

- installs through the `skills` CLI, from its public count at [skills.sh/NeilGilani/hillclimb](https://skills.sh/NeilGilani/hillclimb/startup-site-design). It misses anyone who has turned the CLI's telemetry off, and the skill is listed only after its first counted install.
- presses of the Copy button on the landing page, kept by `site/_worker.js` in a Cloudflare KV store and readable at [/api/stats](https://startup-site-design.pages.dev/api/stats). It stores counts only: no cookies, no IP addresses.
- GitHub clones and views for the last 14 days, which only the repository owner can read.

The skill itself sends nothing anywhere.

Pages built with it are in this repository: `site/index.html` (the skill's own landing page) and six more in `site/examples/`, each for a made-up company and each going after a different one of the seven sites.

What it cannot do: photography, footage or 3D renders. If an idea needs them, the agent says what to supply and leaves a marked space. The detector counts stock parts; it does not tell you a page is good.

## hillclimb: copy that optimizes itself

Open-source, self-hosted AI website optimization.

You add one script tag. An AI model writes alternative versions of your headlines, buttons and copy. A bandit algorithm tests them on real visitors, moves traffic toward what converts, retires what loses, and asks the model for new challengers based on what the results showed. You approve every variant before anyone sees it.

It is the "website that optimizes itself" idea that hosted products sell, as one small Node server you run yourself, with your data in one SQLite file. It runs on a free local model through Ollama, or on Claude or any OpenAI-compatible API.

```
your page ──► hc.js ──► POST /v1/decide ──► Thompson sampling picks a variant per visitor
                 │
                 └────► POST /v1/event  ──► exposures and conversions
                                                  │
        dashboard ◄── you approve ◄── model writes challengers ◄── evolve: retire losers
```

## Quick start

Needs Node 22.13 or newer. One dependency (the Anthropic SDK); the database is Node's built-in SQLite.

```bash
npm install
npm start
```

The server prints a dashboard link with your admin token in it, and a demo page at `/demo` that is already wired up. Open the demo page once, then open the dashboard: the three marked elements on the demo page will be there with AI-written variants waiting for approval.

To watch the loop run without waiting for real traffic, send simulated visitors with hidden "true" conversion rates:

```bash
HILLCLIMB_RATE_LIMIT=0 npm start
npm run simulate -- --token <admin token> --visitors 4500 --evolve-every 1500
```

## Choosing the model

| `HILLCLIMB_LLM` | What it uses | Needs |
|---|---|---|
| `anthropic` | Claude, via the official SDK. Default model `claude-opus-5-5`. | `ANTHROPIC_API_KEY` |
| `ollama` | A local Ollama server. Free. Picks your largest installed model. | Ollama running |
| `openai` | OpenAI, or any OpenAI-compatible server (LM Studio, vLLM, Groq, OpenRouter) through `OPENAI_BASE_URL`. | `OPENAI_API_KEY`, `HILLCLIMB_MODEL` |
| `mock` | Canned rewrites. For tests and wiring checks only. | nothing |

Leave `HILLCLIMB_LLM` unset and it picks the first that is available, in that order. `HILLCLIMB_MODEL` overrides the model name for any provider. With Claude, `HILLCLIMB_EFFORT` sets the effort level (default `medium`), and server-side refusal fallback is switched on, so a request declined by a safety classifier is retried on a fallback model in the same call.

## Putting it on your site

Paste the snippet from the dashboard into the `<head>` of every page, before other scripts and without `async` or `defer`:

```html
<script src="https://YOUR-HILLCLIMB-HOST/hc.js" data-site="SITE_KEY"></script>
```

Then tell hillclimb which text to optimize. Three ways:

1. **In your HTML.** Add `data-hc="some-name"` to a text element. It appears in the dashboard the next time the page loads. Add `data-hc-goal="click:#signup"` to give it its own conversion.
2. **On the page.** In the dashboard, click "Pick on the page". Your site opens with a picker: click the text, then click what counts as a conversion.
3. **By CSS selector**, from the dashboard.

A conversion is one of:

| Goal | Counts when |
|---|---|
| `click:#signup` | the visitor clicks an element matching the selector |
| `submit:form.lead` | a matching form is submitted |
| `url:/thanks*` | the visitor reaches a matching path |
| `event:signup` | your code calls `hillclimb.track('signup')` |

Set a default goal for the whole site and override it per element where needed.

## How it decides

**Assignment.** Each element has a baseline (the text already in your page) and up to three challengers by default. Every arm has a Beta posterior over its conversion rate. For each new visitor, hillclimb draws one sample from each posterior and serves the highest draw (Thompson sampling), so better arms get more traffic while uncertain ones still get explored. 10% of traffic always sees the baseline, so lift is always measured against a current control. A visitor keeps the variant they were first given for as long as it is running.

**Counting.** A visitor counts as exposed only once the element has actually been on screen. A conversion counts once per visitor per variant, and only after an exposure. Common bots are never assigned or counted.

**Retiring.** A challenger is retired when it has under a 5% chance of beating the baseline, or under a 1% chance of being the best arm. This needs only about ten visitors on the arm, on purpose: Thompson sampling starves a bad arm of traffic, so a rule that waited for a large sample would never fire. The posterior is wide when data is thin, so those thresholds are only crossed when the gap is real.

**Winning.** A challenger is flagged a winner when it has at least a 95% chance of being the best arm and both it and the baseline have 100 or more visitors. Promoting it makes it the new baseline and starts a new round against it. Then put that text in your page source.

**Evolving.** On a timer (every 30 minutes by default) and on demand, hillclimb retires what the data has turned against and asks the model to fill the open slots. The model is shown every earlier variant with its numbers and told to build on what worked, avoid what lost, stay near the original length, and state only facts found in the page or in your brand notes.

**Personalizing (optional, per element).** Visitors fall into four segments: mobile or desktop, new or returning. With personalization on, each segment's own data sits on top of a prior built from the arm's overall rate and worth at most 20 visitors, so a segment with little data follows the overall result and a segment with a lot of data can settle on a different variant.

## What it does not do

- **Text only.** Variants replace an element's text. No layout, image or style changes. Elements that contain other elements (a headline with a styled `<span>` inside) lose that inner markup when a variant is shown, so target the innermost text.
- **It is not a significance test.** The numbers are Bayesian probabilities from a bandit that changes its own traffic split. They are good for deciding what to show; do not report them as p-values.
- **Conversion rates drift.** A baseline measured over a month and a challenger added yesterday did not see the same visitors. The baseline holdout limits this but does not remove it.
- **One process, one SQLite file.** Fine for a site with tens of thousands of visitors a day. There is no clustering.
- **Anti-flicker has limits.** On a visitor's first page view the browser does not yet know which elements are optimized, so only `data-hc` elements (and any selectors you list in `data-hide`) are hidden while the decision loads, for at most 800 ms. On later views the last decision is applied immediately from local storage.

## Safety and privacy

- **Nothing goes live unapproved** unless you turn on auto-approve for a site.
- **Variants cannot inject code.** They are stored as plain text and written to the page with `textContent`, never `innerHTML`.
- **No cookies and no personal data.** The snippet keeps a random visitor id and the variants that browser has seen in `localStorage`. The server stores that id, the variant, a segment label and timestamps. No IP addresses, no user agents, no fingerprinting.
- **The dashboard and admin API need the admin token.** It is generated on first start and saved to `data/admin-token`, or set `HILLCLIMB_ADMIN_TOKEN` yourself.
- **The public endpoints are open by design** (a browser has to reach them), rate limited per IP, and can be locked to your domain in site settings. Someone who knows your site key could still send fake events. Discovery can add elements but can never put text in front of visitors.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT`, `HOST` | `4700`, `127.0.0.1` | Where the server listens. Set `HOST=0.0.0.0` behind a reverse proxy. |
| `HILLCLIMB_DATA` | `./data` | Folder for the database and admin token. |
| `HILLCLIMB_PUBLIC_URL` | the URL you opened | The address shown in the install snippet. |
| `HILLCLIMB_ADMIN_TOKEN` | generated | Dashboard and API token. |
| `HILLCLIMB_EVOLVE_MINUTES` | `30` | How often evolve runs by itself. `0` turns the timer off. |
| `HILLCLIMB_RATE_LIMIT` | `600` | Public requests per minute per IP. `0` turns it off. |
| `HILLCLIMB_DEMO` | on | Set to `0` to skip creating the demo site on first start. |

Serve it over HTTPS in production (any reverse proxy works); browsers will not load the snippet from plain HTTP on an HTTPS site.

## Layout

```
src/server.js      HTTP server: public endpoints, admin API, static files
src/core.js        assignment, counting, retiring, generating: the loop
src/bandit.js      Thompson sampling and the posterior maths
src/generate.js    the prompt, and validation of what the model returns
src/providers/     Claude, OpenAI-compatible (incl. Ollama), mock
src/snippet.js     the script that runs on your site (served as /hc.js)
src/picker.js      the click-to-pick overlay
public/            the dashboard (plain JS, no build step)
scripts/simulate.js  pretend traffic with hidden true rates
test/              node --test
```

```bash
npm test
```

## design-model

`design-model/` is an earlier approach, kept for reference: a crawler that obeys robots.txt, a script that rewrites a page's computed styles as clean Tailwind HTML, and a LoRA fine-tune of a code model on the result. The first fine-tune was no better than the base model, which is why the skill exists. The captured pages and the trained adapter are not published, because they hold other companies' pages; the code and the site list are.

## License

MIT
