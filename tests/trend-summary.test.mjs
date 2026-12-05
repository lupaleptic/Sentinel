// The sentence under the direction: strength, smaller timeframes, next check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { strengthWord, smallerWord, nextCheck } from '../lib/trend-summary.ts';

test('strength follows the live reading against the confirmed direction', () => {
  assert.equal(strengthWord('DOWNTREND', -0.8), 'Strong downtrend');
  assert.equal(strengthWord('DOWNTREND', -0.3), 'Steady downtrend');
  assert.equal(strengthWord('DOWNTREND', 0), 'Weak downtrend');
  assert.equal(strengthWord('DOWNTREND', 0.5), 'Fading downtrend');
  assert.equal(strengthWord('UPTREND', 0.9), 'Strong uptrend');
  assert.equal(strengthWord('NO CONFIRMED TREND', 0.4), 'No clear direction, leaning up');
});

test('smaller timeframes: agree, or name the ones turning', () => {
  const tf = (pairs) => pairs.map(([label, score]) => ({ label, score }));
  assert.equal(smallerWord('DOWNTREND', tf([['1M', -0.8], ['5M', -0.6], ['15M', -0.9]])), 'Smaller timeframes agree');
  assert.equal(smallerWord('DOWNTREND', tf([['1M', 0.7], ['5M', 0.6], ['15M', -0.9], ['30M', -0.8]])), '1M and 5M are turning up');
  assert.equal(smallerWord('DOWNTREND', tf([['1M', 0.7], ['5M', -0.6]])), '1M is turning up');
  assert.equal(smallerWord('DOWNTREND', tf([['1M', 0.7], ['5M', 0.6]])), 'Smaller timeframes are turning up');
  assert.equal(smallerWord('UPTREND', tf([['1M', -0.7], ['5M', 0.6]])), '1M is turning down');
  assert.equal(smallerWord('NO CONFIRMED TREND', tf([['1M', 0.6], ['5M', 0.5], ['15M', 0]])), '1M and 5M lean up');
  assert.equal(smallerWord('DOWNTREND', []), null);
});

test('next check counts down to the candle close', () => {
  const now = Date.UTC(2026, 11, 5, 12, 0);
  assert.equal(nextCheck(now + 24 * 60000, now, true), 'Next check in 24 min');
  assert.equal(nextCheck(now + 30000, now, true), 'Next check in 1 min');
  assert.equal(nextCheck(now + 5 * 3600000, now, true), 'Next check in 5 h');
  assert.equal(nextCheck(now + 24 * 60000, now, false), null);
});
