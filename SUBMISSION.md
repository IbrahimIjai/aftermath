# Aftermath | Solana market history

**Track** Analytics, Data & Media with CoinGecko Data

**Short description**

Aftermath reconstructs the rise and decline of Solana liquidity pools. Replay daily prices and trading volume, compare losses across markets and export the evidence behind each finding.

**What we found**

How much does your choice of pool change the story of a market collapse? We matched 180 daily closes for three Solana pools to CoinGecko’s coin-wide midnight prices. The largest difference in maximum drawdown was just 0.22 percentage points. The choice of threshold changed the headline. All three pools fell at least 50% from a running high, two fell at least 60%, and only Fartcoin crossed 70%.

Fartcoin’s worst observed decline ran from August 26 to December 14, 2026. The pool fell 74.81% over 110 days. CoinGecko’s wider series fell 74.83% at worst. These selected cases illustrate a research method. They cannot establish a survival rate for all Solana tokens.

**How it works**

A Rust and Axum API checks pool identities, filters unfinished daily candles and computes declines and recoveries. The React archive lets readers inspect the underlying Solana markets, replay the timeline, change the comparison threshold and download the results. The fixed edition includes three verified histories and the corresponding coin benchmarks. The full app also searches live pools using CoinGecko’s onchain API.

**Source code** [github.com/IbrahimIjai/aftermath](https://github.com/IbrahimIjai/aftermath)

Data provided by [CoinGecko](https://www.coingecko.com/en/api).
