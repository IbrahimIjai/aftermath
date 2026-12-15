# Aftermath

**Every token has a story. Not all survive.**

An interactive archive for researchers and writers covering Solana markets. Replay daily closes, inspect trading volume, and compare a pool's worst decline with the wider coin market.

![The Fartcoin replay on the landing page](docs/home1440.png)
![Pool investigation and benchmark](docs/pool1440.png)
![Comparison results](docs/lab1440.png)

## Quick start

Install Bun, stable Rust with Cargo and Node 22+ for validation scripts. From the workspace root run

```sh
bun install --frozen-lockfile
test -f server/.env || cp server/.env.example server/.env
test -f web/.env || cp web/.env.example web/.env
bun run server
```

In a second terminal run `bun run dev`. The defaults are http://localhost:5173 and http://localhost:8081. If port 5173 is busy, set `VITE_PORT` in web/.env to a free port and `WEB_ORIGIN` in server/.env to that exact origin and restart the API. Use localhost consistently.

Set `CG_API_KEY` only in server/.env. Use `CG_PLAN=pro` for Analyst or `demo` for Demo. Without a key the server uses the public GeckoTerminal API for discovery and live history. The frozen studies work offline with the local server running. A rejected configured key produces an error. No credential is required by the browser.

## How CoinGecko API is used

Axum requests Solana pool search, new pools, pool metadata and [daily OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address). The backend chooses the Demo or Pro URL and header. Pool snapshots come from Pro. The coin-wide benchmark comes from the public [market chart](https://docs.coingecko.com/reference/coins-id-market-chart) endpoint. Data provided by [CoinGecko](https://www.coingecko.com/en/api).

## How Solana is used

Each investigation is keyed by a Solana liquidity pool address. Base mint identity distinguishes tokens sharing a ticker. Discovery uses the solana network and reports current USD reserves and trailing 24h volume. A pool can be younger than its token. No wallet connection or transaction is required.

## Case studies

The 15 December 2026 edition compares three manually chosen pools. The 180 daily closes run from 18 June through 14 December UTC. The largest absolute difference between pool and coin-wide maximum drawdown was 0.2181 percentage points, rounded to four decimals, for WIF. Only Fartcoin crossed 70%. See [DEMO.md](DEMO.md) for exact dates and the recording sequence.

| Pool and source | Base mint |
| --- | --- |
| [Fartcoin / SOL](https://www.geckoterminal.com/solana/pools/Bzc9NZfMqkXR6fz1DBph7BDf9BroyEf6pnzESP7v5iiw) | `9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump` |
| [POPCAT / SOL](https://www.geckoterminal.com/solana/pools/FRhB8L7Y9Qq41qZXYLtC2nw8An1RJfLLxRF2x9RwLLMo) | `7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr` |
| [$WIF / SOL](https://www.geckoterminal.com/solana/pools/EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx) | `EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm` |

The sanitized [fixture](server/src/studies.json) preserves pool metadata, base identity, OHLCV rows and coin prices. For each pool the capture used the following paths relative to /api/v3.

```text
/onchain/networks/solana/pools/{address}
/onchain/networks/solana/pools/{address}/ohlcv/day?aggregate=1&limit=181&currency=usd&token=base&include_empty_intervals=false
/coins/{coingecko_coin_id}/market_chart?vs_currency=usd&days=180
```

Live requests roll forward. Use the fixture to reproduce the frozen results. The Rust calculation compares each close to its running high and retains the largest percentage decline. Recovery is the first later close reaching that high after the trough. Gaps count toward elapsed time. The benchmark uses the following midnight's coin price for each UTC day. A pool's intraday low and its closing drawdown answer different questions.

No verified launch cohort with coverage of inactive pools and suitable reuse rights was established. The sample is selected, may be biased toward markets still listed, and cannot establish survival rates or causes. Lab rows are pools, potentially sharing a mint. Failed histories and fewer than two observations are excluded from the threshold denominator.

## API

| GET | Result |
| --- | --- |
| /health | Process status and whether a key is configured |
| /v1/studies?days=180 | Frozen studies with coin benchmarks, window clamped to 7–180 days |
| /v1/pools?q=WIF&page=1 | Search, or recent pools with blank query. Pages 1–5 |
| /v1/pools/{address}/history?days=180 | Pool, candles, statistics, timestamp, source and method. Accepts 7–180 days |

Live provider responses are cached for 120 seconds within a UTC day. Misses are serialized and capped at 25 upstream calls per minute per process. Provider throttling triggers a one-minute cooldown. Invalid parameters return 400, throttling 429 and upstream failures 502. Use edge limits for public traffic.

## Validation

```sh
bun run check
bun run test
bun run build
(cd server && cargo fmt --check && cargo check && cargo test && cargo clippy && cargo build --release)
bun run verify  # running API, checks all nine pool/window pairs and benchmarks
bun run smoke   # running API with key, live SOL search and drawdown
bun run browser # both servers running, Chrome installed
```

Override `API_URL` for smoke and verify, `WEB_URL` for browser tests and `CHROME` for the executable path. Set `SCREENSHOTS=1` to refresh docs images. The browser suite exercises live endpoints and simulates empty search and 429 responses only in test interception.

## Deployment

1. Build from the repository root with `docker build -t aftermath-api server`. Run locally with `docker run --rm --env-file server/.env -p 8081:8081 aftermath-api` after stopping the native API. The image runs as a non-root user.
2. On a Docker host use server as build context. Inject CG_API_KEY as a secret, CG_PLAN=pro, PORT=8081 or the host port, and WEB_ORIGIN=https://your-site.vercel.app without a trailing slash. Enable HTTPS at ingress, rate limits and a /health probe. Keep the API private until the origin is set.
3. In Vercel use the web root with workspace files outside the root included. Install with `cd .. && bun install --frozen-lockfile`, build with `bun run build` from web, output dist. Set VITE_API_URL to the public HTTPS API origin before building. web/vercel.json rewrites direct pool routes to index.html.
4. Follow [RELEASE.md](RELEASE.md) for public checks. Keep .env files out of source control and hosting build contexts.

## Hackathon work

The December 15 work extends the existing scaffold with the frozen pool-versus-coin study, capture verification, decline and recovery timing, volume and gap rendering, playback controls, live drawdown sorting, threshold comparisons, evidence sharing, browser tests and container hardening.

## Portable judging edition

With the local API running, use `bun run portable` to verify every frozen series and package the production interface as `release/index.html`. Open the file in Chrome or serve it from a static host. Hash routes support direct navigation and refresh without rewrite rules. This edition searches the three archived pools and supports replay, window changes, comparisons and exports. Live discovery requires the full deployment above.

Run `PORTABLE=1 bun run browser` to exercise the portable build with network access disabled. The generated release folder is ignored by Git. See [SUBMISSION.md](SUBMISSION.md) for the project description.
