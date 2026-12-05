import test from 'node:test';
import assert from 'node:assert/strict';
import { momentumScale } from '../lib/momentum.ts';

const U = 'UPTREND', D = 'DOWNTREND', N = 'NO CONFIRMED TREND';

test('smaller timeframes all agreeing give a full score; the nearest counts most', () => {
  assert.equal(momentumScale('1h', U, { '3m': U, '5m': U, '15m': U, '30m': U }).score, 1);
  const r = momentumScale('1h', U, { '3m': U, '5m': U, '15m': U, '30m': U });
  assert.equal(r.label, 'Building');
  const near = momentumScale('1h', U, { '30m': D, '15m': U, '5m': U, '3m': U });
  const far = momentumScale('1h', U, { '30m': U, '15m': U, '5m': U, '3m': D });
  assert.ok(near.score < far.score, 'a turn on the nearest timeframe weighs more');
});

test('momentum eases when smaller timeframes turn against the trend', () => {
  const r = momentumScale('1h', U, { '30m': D, '15m': D, '5m': N, '3m': U });
  assert.equal(r.label, 'Easing');
  assert.ok(r.score < 0 && r.score > -1);
  assert.equal(momentumScale('4h', D, { '1h': D, '30m': D }).label, 'Building');
  assert.equal(momentumScale('4h', D, { '1h': U, '30m': U }).label, 'Easing');
  assert.equal(momentumScale('4h', N, { '1h': U, '30m': U }).label, 'Leaning up');
  assert.equal(momentumScale('4h', U, { '1h': N, '30m': N }).label, 'Mixed');
});

test('smallest timeframe, locked and missing data are reported, not invented', () => {
  assert.deepEqual(momentumScale('3m', U, {}), { kind: 'none' });
  assert.deepEqual(momentumScale('1h', U, { '30m': 'UNAVAILABLE' }), { kind: 'unavailable' });
  assert.deepEqual(momentumScale('4h', U, { '1h': U, '30m': 'UNAVAILABLE' }).used, ['1h']);
});
