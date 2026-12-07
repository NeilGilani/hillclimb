// Beta-Bernoulli Thompson sampling.
//
// Every arm (the control plus each live variant) has a Beta posterior over its
// conversion rate. To pick an arm for a visitor we draw one sample from each
// posterior and serve the highest draw. Arms that are probably better get
// more traffic; arms we know little about still get explored.

/** Small seedable PRNG so tests and simulations are reproducible. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rng) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Marsaglia-Tsang gamma sampler.
function gamma(shape, rng) {
  if (shape < 1) {
    const u = rng() || 1e-12;
    return gamma(shape + 1, rng) * Math.pow(u, 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x;
    let v;
    do {
      x = normal(rng);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng() || 1e-12;
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function betaSample(a, b, rng = Math.random) {
  const x = gamma(a, rng);
  const y = gamma(b, rng);
  return x / (x + y);
}

/**
 * Posterior parameters for one arm.
 *
 * arm.n / arm.s are exposures and conversions across all visitors. When
 * `segment` is given and the arm has per-segment counts, the segment's own
 * data is used on top of a prior built from the arm's overall rate. The prior
 * is worth at most PRIOR_STRENGTH visitors, so a segment with little data
 * behaves like the overall arm and a segment with lots of data speaks for
 * itself.
 */
const PRIOR_STRENGTH = 20;

export function posterior(arm, segment) {
  const n = arm.n || 0;
  const s = arm.s || 0;
  const seg = segment && arm.segments ? arm.segments[segment] : null;
  if (!seg) return { a: 1 + s, b: 1 + (n - s) };
  const strength = Math.min(PRIOR_STRENGTH, n - seg.n);
  const otherN = n - seg.n;
  const otherRate = otherN > 0 ? (s - seg.s) / otherN : 0.5;
  return {
    a: 1 + strength * otherRate + seg.s,
    b: 1 + strength * (1 - otherRate) + (seg.n - seg.s),
  };
}

/**
 * Pick the arm to serve.
 * `holdout` is the share of traffic that always sees the control, so there is
 * always a clean baseline to measure lift against.
 */
export function choose(arms, { holdout = 0.1, rng = Math.random, segment = null } = {}) {
  if (!arms.length) return null;
  const control = arms.find((a) => a.isControl);
  if (arms.length === 1) return arms[0];
  if (control && rng() < holdout) return control;
  let best = null;
  let bestDraw = -1;
  for (const arm of arms) {
    const { a, b } = posterior(arm, segment);
    const draw = betaSample(a, b, rng);
    if (draw > bestDraw) {
      bestDraw = draw;
      best = arm;
    }
  }
  return best;
}

function quantile(sorted, q) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * Monte Carlo summary of where each arm stands.
 * Returns a Map of arm id to:
 *   rate, rateLo, rateHi    posterior mean and 95% interval of the conversion rate
 *   pBest                   probability this arm has the highest true rate
 *   pBeatsControl           probability this arm's true rate is above the control's
 *   lift, liftLo, liftHi    relative lift over control, median and 95% interval
 *   share                   expected share of traffic under the current policy
 */
export function analyze(arms, { draws = 4000, rng = Math.random, holdout = 0.1 } = {}) {
  const out = new Map();
  if (!arms.length) return out;
  const controlIdx = arms.findIndex((a) => a.isControl);
  const params = arms.map((a) => posterior(a));
  const samples = arms.map(() => new Float64Array(draws));
  const wins = new Array(arms.length).fill(0);
  const beats = new Array(arms.length).fill(0);
  const lifts = arms.map(() => new Float64Array(draws));

  for (let d = 0; d < draws; d++) {
    let best = 0;
    let bestV = -1;
    for (let i = 0; i < arms.length; i++) {
      const v = betaSample(params[i].a, params[i].b, rng);
      samples[i][d] = v;
      if (v > bestV) {
        bestV = v;
        best = i;
      }
    }
    wins[best]++;
    if (controlIdx >= 0) {
      const c = samples[controlIdx][d];
      for (let i = 0; i < arms.length; i++) {
        if (samples[i][d] > c) beats[i]++;
        lifts[i][d] = c > 0 ? (samples[i][d] - c) / c : 0;
      }
    }
  }

  const solo = arms.length === 1;
  for (let i = 0; i < arms.length; i++) {
    const sorted = Float64Array.from(samples[i]).sort();
    const { a, b } = params[i];
    const pBest = wins[i] / draws;
    const isControl = i === controlIdx;
    const entry = {
      n: arms[i].n || 0,
      s: arms[i].s || 0,
      rate: a / (a + b),
      rateLo: quantile(sorted, 0.025),
      rateHi: quantile(sorted, 0.975),
      pBest,
      pBeatsControl: null,
      lift: null,
      liftLo: null,
      liftHi: null,
      share: solo ? 1 : (1 - holdout) * pBest + (isControl ? holdout : 0),
    };
    if (controlIdx >= 0 && !isControl) {
      const ls = Float64Array.from(lifts[i]).sort();
      entry.pBeatsControl = beats[i] / draws;
      entry.lift = quantile(ls, 0.5);
      entry.liftLo = quantile(ls, 0.025);
      entry.liftHi = quantile(ls, 0.975);
    }
    out.set(arms[i].id, entry);
  }
  return out;
}

/**
 * Decide what the evidence says about each challenger.
 *   'losing'    very unlikely to beat the control: retire it
 *   'outpaced'  may beat the control, but has almost no chance of being the
 *               best arm, so its slot is better spent on a new challenger
 *   'winning'   enough data on both sides, and very likely the best arm
 *   'learning'  anything else
 *
 * Thompson sampling stops sending traffic to an arm that looks bad, so a bad
 * arm may never collect `minExposures` visitors (against a strong leader it
 * can stall after a dozen). Retiring therefore needs only a token number of
 * visitors: the posterior is wide when data is thin, so it crosses these
 * thresholds only when the contrast with the other arms is real.
 */
export function verdict(stats, controlStats, { minExposures = 100, pruneBelow = 0.05, winAbove = 0.95 } = {}) {
  if (!stats || stats.pBeatsControl == null) return 'learning';
  const floor = Math.max(10, Math.round(minExposures / 10));
  if (stats.n >= floor && stats.pBeatsControl < pruneBelow) return 'losing';
  if (stats.n >= floor && stats.pBest < pruneBelow / 5) return 'outpaced';
  if (stats.n < minExposures) return 'learning';
  if (controlStats && controlStats.n >= minExposures && stats.pBest >= winAbove) return 'winning';
  return 'learning';
}
