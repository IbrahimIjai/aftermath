# Aftermath | Two-minute recording

Run `bun run verify` and `bun run smoke` first. Use a 1440 × 900 browser, default zoom. Keep the fixed case studies selected for the comparison. Live windows roll daily.

| Time | Screen and action | Voiceover |
| --- | --- | --- |
| 0:00–0:14 | Home. Hover over the August high, then the end of the line. | Every token has a story. Not all survive. When a pool falls by three quarters, how much of that decline shows up across the coin’s wider market? |
| 0:14–0:29 | Explore the archive. Toggle 70%+ decline. Open Fartcoin / SOL. | We selected three Solana pools and froze the same 180 days of CoinGecko data for each. Only Fartcoin crossed the 70 percent line. Let’s reconstruct that decline. |
| 0:29–0:49 | Scroll to replay. Press Peak, Play, Pause, then Trough. | On August 26, the pool closed near 22 cents. Over 110 days it fell to about five and a half cents. That’s a 74.8 percent drawdown using daily closes. We exclude the unfinished day. |
| 0:49–1:06 | Show observed milestones and benchmark. Export evidence JSON. | CoinGecko’s coin-wide series shows almost exactly the same maximum loss. The gap is only 0.02 percentage points. The export contains the pool candles and timestamped benchmark prices so anyone can check it. |
| 1:06–1:30 | Lab. Add all three studies. Analyze 3 pools. Scroll down. Select 50%, 60%, then 70%. | Change the cutoff and the story changes. All three crossed 50 percent. POPCAT and Fartcoin crossed 60. Only Fartcoin crossed 70. Across these three pools the largest gap from the coin-wide drawdown was less than a quarter of a percentage point. |
| 1:30–1:45 | Export comparison evidence. Open Method. | These are selected markets. We can’t estimate a Solana survival rate from them. Missing days stay missing, and a falling price alone can’t tell us why it happened. |
| 1:45–2:00 | Archive. Search WIF. Show the pool addresses and live reserves. | Search a new Solana pool by name or mint. The Rust backend retrieves CoinGecko onchain data, and each investigation has its own link. That’s Aftermath, a market archive you can audit. |

## Recording reference

The fixed window covers 18 June through 14 December 2026 UTC. All three have 180 closed observations. See the [source mapping](README.md#case-studies) for pool and mint identities.

| Pool | High to trough | Pool drawdown | Coin drawdown |
| --- | --- | ---: | ---: |
| Fartcoin / SOL | Aug 26 to Dec 14 | 74.812% | 74.833% |
| POPCAT / SOL | Sep 25 to Dec 5 | 64.671% | 64.521% |
| $WIF / SOL | Sep 22 to Dec 14 | 58.766% | 58.548% |

The pool and coin series can share underlying trades. Similar maximum losses do not imply identical paths, independent verification of prices, or a causal relationship.
