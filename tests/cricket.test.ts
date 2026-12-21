import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFallbackCommentary,
  calculateEconomy,
  calculateRunRate,
  calculateStrikeRate,
  fallbackModerateChat,
  formatOvers,
  getBucketForRuns,
  getDeliveryOverNumber,
  scorePrediction,
} from '../src/server/cricket.ts';
import { SlidingWindowRateLimiter } from '../src/server/auth.ts';

test('formatOvers uses legal deliveries only', () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(1), '0.1');
  assert.equal(formatOvers(5), '0.5');
  assert.equal(formatOvers(6), '1.0');
  assert.equal(formatOvers(7), '1.1');
  assert.equal(formatOvers(120), '20.0');
});

test('run rate, strike rate, and economy calculations are accurate', () => {
  assert.equal(calculateRunRate(0, 0), 0);
  assert.equal(calculateRunRate(12, 6), 12);
  assert.equal(calculateRunRate(45, 30), 9);
  assert.equal(calculateStrikeRate(30, 15), 200);
  assert.equal(calculateEconomy(24, 18), 8);
});

test('delivery over numbers are 1-indexed', () => {
  assert.equal(getDeliveryOverNumber(0), 1);
  assert.equal(getDeliveryOverNumber(5), 1);
  assert.equal(getDeliveryOverNumber(6), 2);
  assert.equal(getDeliveryOverNumber(11), 2);
  assert.equal(getDeliveryOverNumber(12), 3);
});

test('prediction buckets and scoring award 10 / 3 / 0 correctly', () => {
  assert.equal(getBucketForRuns(0), '0-5');
  assert.equal(getBucketForRuns(5), '0-5');
  assert.equal(getBucketForRuns(6), '6-10');
  assert.equal(getBucketForRuns(10), '6-10');
  assert.equal(getBucketForRuns(11), '11+');

  assert.deepEqual(scorePrediction('0-5', 4), { actualBucket: '0-5', points: 10, isExact: true });
  assert.deepEqual(scorePrediction('0-5', 8), { actualBucket: '6-10', points: 3, isExact: false });
  assert.deepEqual(scorePrediction('0-5', 14), { actualBucket: '11+', points: 0, isExact: false });
  assert.deepEqual(scorePrediction('6-10', 12), { actualBucket: '11+', points: 3, isExact: false });
  assert.deepEqual(scorePrediction('11+', 18), { actualBucket: '11+', points: 10, isExact: true });
});

test('fallback commentary stays strictly grounded in delivery input', () => {
  const line = buildFallbackCommentary({
    displayOver: '2.3',
    batterName: 'V. Kohli',
    bowlerName: 'M. Starc',
    eventType: 'six',
    runsOffBat: 6,
    extraRuns: 0,
    totalRuns: 6,
  });
  assert.match(line, /2\.3/);
  assert.match(line, /V\. Kohli/);
  assert.match(line, /M\. Starc/);
  assert.match(line, /6/);
});

test('rate limiter enforces 5 messages per 10 seconds', () => {
  const limiter = new SlidingWindowRateLimiter(5, 10_000);
  for (let i = 0; i < 5; i++) {
    assert.equal(limiter.check('fan-1').allowed, true);
  }
  assert.equal(limiter.check('fan-1').allowed, false);
  assert.equal(limiter.check('fan-2').allowed, true);
});

test('deterministic chat moderation blocks abuse and allows cricket banter', () => {
  assert.equal(fallbackModerateChat('What a massive six by Kohli!').allowed, true);
  assert.equal(fallbackModerateChat('Terrible shot selection there.').allowed, true);
  assert.equal(fallbackModerateChat('you are a bastard').allowed, false);
});
