import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, betaSample, choose, mulberry32, posterior, verdict } from '../src/bandit.js';

test('betaSample has the right mean and stays in (0, 1)', () => {
  const rng = mulberry32(1);
  for (const [a, b] of [[1, 1], [3, 7], [0.5, 0.5], [40, 960]]) {
    let sum = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) {
      const x = betaSample(a, b, rng);
      assert.ok(x > 0 && x < 1);
      sum += x;
    }
    assert.ok(Math.abs(sum / N - a / (a + b)) < 0.01, `mean of Beta(${a}, ${b})`);
  }
});

test('Thompson sampling sends most traffic to the best arm', () => {
  const rng = mulberry32(7);
  const truth = { control: 0.05, a: 0.03, b: 0.09 };
  const arms = Object.keys(truth).map((id) => ({ id, isControl: id === 'control', n: 0, s: 0 }));
  const late = { control: 0, a: 0, b: 0 };
  for (let i = 0; i < 6000; i++) {
    const arm = choose(arms, { holdout: 0.1, rng });
    arm.n++;
    if (rng() < truth[arm.id]) arm.s++;
    if (i >= 4000) late[arm.id]++;
  }
  assert.ok(late.b / 2000 > 0.7, `best arm got ${late.b} of the last 2000`);
  assert.ok(late.control / 2000 >= 0.07, 'control keeps its holdout share');
  assert.ok(late.a / 2000 < 0.1, 'the weak arm is starved');
});

test('analyze reports who is winning and by how much', () => {
  const arms = [
    { id: 'control', isControl: true, n: 2000, s: 100 },
    { id: 'better', n: 2000, s: 150 },
    { id: 'worse', n: 2000, s: 60 },
  ];
  const result = analyze(arms, { rng: mulberry32(3), draws: 6000 });
  const better = result.get('better');
  const worse = result.get('worse');
  assert.ok(better.pBeatsControl > 0.99);
  assert.ok(better.pBest > 0.95);
  assert.ok(better.lift > 0.3 && better.lift < 0.7, `lift ${better.lift}`);
  assert.ok(better.liftLo < better.lift && better.lift < better.liftHi);
  assert.ok(worse.pBeatsControl < 0.01);
  assert.equal(result.get('control').pBeatsControl, null);
  const shares = [...result.values()].reduce((sum, r) => sum + r.share, 0);
  assert.ok(Math.abs(shares - 1) < 1e-9, 'traffic shares add up to 1');

  const control = result.get('control');
  assert.equal(verdict(better, control), 'winning');
  assert.equal(verdict(worse, control), 'losing');
});

test('verdict waits for enough visitors', () => {
  const arms = [
    { id: 'control', isControl: true, n: 30, s: 1 },
    { id: 'v', n: 30, s: 9 },
  ];
  const result = analyze(arms, { rng: mulberry32(5) });
  assert.equal(verdict(result.get('v'), result.get('control')), 'learning');
});

test('a segment with little data leans on the arm overall, one with lots stands alone', () => {
  const arm = { n: 1000, s: 100, segments: { 'm:n': { n: 4, s: 4 }, 'd:n': { n: 996, s: 96 } } };
  const thin = posterior(arm, 'm:n');
  const thinRate = thin.a / (thin.a + thin.b);
  assert.ok(thinRate < 0.35, `4 of 4 should not read as 100%: ${thinRate}`);

  const split = { n: 2000, s: 200, segments: { 'm:n': { n: 1000, s: 20 }, 'd:n': { n: 1000, s: 180 } } };
  const mobile = posterior(split, 'm:n');
  assert.ok(mobile.a / (mobile.a + mobile.b) < 0.04, 'mobile rate follows mobile data');
});
