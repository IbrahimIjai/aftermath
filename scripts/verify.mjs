// Recompute every decline using all ordered pairs, independently of the Rust running peak.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const base = (process.env.API_URL || "http://localhost:8081").replace(
  /\/$/,
  "",
);
const raw = JSON.parse(
  readFileSync(new URL("../server/src/studies.json", import.meta.url)),
);
const day = 86400;
function loss(values) {
  let largest = 0;
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      largest = Math.max(largest, (100 * (values[i] - values[j])) / values[i]);
    }
  }
  return largest;
}
for (const days of [30, 90, 180]) {
  const res = await fetch(base + "/v1/studies?days=" + days);
  assert(res.ok);
  const data = await res.json();
  assert.equal(data.length, 3);
  for (const { pool, stats, candles, benchmark, asOf } of data) {
    const input = raw.find((r) => r.pool.attributes.address === pool.address);
    assert.equal(input.base.address, pool.mint);
    assert.equal(input.base.coingecko_coin_id, benchmark.id);
    const end = Math.floor(asOf / day) * day;
    const series = input.rows
      .filter(([t]) => t < end && t >= end - days * day)
      .reverse();
    assert.equal(candles.length, days);
    assert.equal(benchmark.prices.length, days);
    for (let i = 0; i < days; i++) {
      const [t, , , , close] = series[i];
      assert.equal(t, candles[i].time);
      assert.equal(benchmark.prices[i][0], t + day);
      assert(Math.abs(close / candles[i].close - 1) < 1e-12);
      const price = input.prices.find(([ms]) => ms === (t + day) * 1000)[1];
      assert(Math.abs(price / benchmark.prices[i][1] - 1) < 1e-12);
    }
    const poolLoss = loss(series.map((row) => row[4])),
      coinLoss = loss(benchmark.prices.map((row) => row[1]));
    assert(Math.abs(poolLoss - stats.maxDrawdownPct) < 1e-9);
    assert(Math.abs(coinLoss - benchmark.drawdown) < 1e-9);
    console.log(days, pool.name, poolLoss.toFixed(3), coinLoss.toFixed(3));
  }
}
