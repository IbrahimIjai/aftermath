# Aftermath release gate

1. Follow [README](README.md) for configuration, frozen verification, live smoke, browser tests and production builds. Keep Bun and Cargo lockfiles. Verify no secret appears in source, assets, logs or version history. Rotate any key shared outside a secret manager.
2. Build the server image and test it with the same environment as production. Restrict WEB_ORIGIN to the deployed site. Check HTTPS, rate limits and /health. Build web with the HTTPS API origin.
3. Run `API_URL=https://your-api bun run verify` and `API_URL=https://your-api bun run smoke`. Check a pool URL with ?study=1&days=90 after refresh, a live lookup, export, phone navigation and the lab.
4. Check public reuse rights for the captured data and the current [track requirements](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data). Verify submission availability directly on Superteam. Keep this entry separate from GeckoLens.
5. Record [DEMO.md](DEMO.md) in under three minutes. Confirm that the app, public GitHub repository and video open signed out. Submit the links only after approval.
