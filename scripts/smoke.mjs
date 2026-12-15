// Live API smoke test. No fake fallback; exits nonzero if a real check fails.
import assert from "node:assert/strict";
const base = (process.env.API_URL || "http://localhost:8081").replace(
  /\/$/,
  "",
);
async function request(path, body) {
  const response = await fetch(base + path, {
    signal: AbortSignal.timeout(50000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await response.json();
  assert(response.ok, `${path}: ${response.status} ${JSON.stringify(data)}`);
  return data;
}
const health = await request("/health");
assert(health.ok && health.configured, "API key is not configured");
console.log("PASS health");
const { pools } = await request("/v1/pools?q=SOL");
assert(pools.length, "No matching pools");
const p = pools[0];
console.log("PASS search", p.name);
const h = await request(`/v1/pools/${p.address}/history?days=30`);
assert.equal(h.pool.address, p.address);
assert(h.candles.length >= 2 && h.stats, "Insufficient history");
assert.equal(h.stats.observations, h.candles.length);
let peak = 0,
  dd = 0;
for (const c of h.candles) {
  assert(c.close > 0);
  peak = Math.max(peak, c.close);
  dd = Math.max(dd, (1 - c.close / peak) * 100);
}
assert(Math.abs(dd - h.stats.maxDrawdownPct) < 1e-8, "drawdown mismatch");
console.log(
  "PASS live historical data and independent drawdown check",
  h.stats.maxDrawdownPct,
);
