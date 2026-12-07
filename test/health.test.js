const assert = require('assert');
const { computeSafetyScore } = require('../lib/tokenHealth');

const safe = computeSafetyScore({
  mintRevoked: true,
  freezeRevoked: true,
  top10Pct: 28,
  totalReserveUsd: 1_200_000,
  volume24hUsd: 800_000,
  buys24h: 1200,
  sells24h: 800,
});
assert.strictEqual(safe.score, 100);
assert.strictEqual(safe.verdict, 'SAFE / LIQUID');
assert.strictEqual(safe.buyRatioPct, 60);

const rug = computeSafetyScore({
  mintRevoked: false,
  freezeRevoked: false,
  top10Pct: 82,
  totalReserveUsd: 8000,
  volume24hUsd: 1200,
  buys24h: 3,
  sells24h: 10,
});
assert(rug.score <= 10, `Expected high-risk score <= 10, got ${rug.score}`);
assert.strictEqual(rug.verdict, 'HIGH RISK');

console.log('ALL TOKENPULSE UNIT TESTS PASSED!');
