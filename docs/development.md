# Development

[Back to the README](../README.md)

## Run locally

Use Node 24, pnpm 10.33.0, Python 3, and the logged-in human [Infisical CLI](https://infisical.com/docs/cli/overview).

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm secrets:check
pnpm dev --port auto
```

Open the printed loopback URL. Development uses AgentBridge at `AGENTBRIDGE_BASE_URL` (default `http://127.0.0.1:8082/api/v1`). The launcher checks access to the pinned `shelf-scan` Infisical project (`77d395b6-7a0d-454e-906d-da4b53dc3817`), `dev`, root `/`, and reads only the optional `AGENTBRIDGE_API_KEY`. Values stay in memory. Missing optional tokens use the gateway's unauthenticated mode; authentication or provider errors stop startup. Inherited OpenRouter keys cannot reach development. `pnpm dev:sample` remains credential-free and offline. `pnpm dev:app` can use an already configured AgentBridge environment. Production and Preview use their own server-only OpenRouter key with `deepseek/deepseek-v4.1-flash-1017`.

All server scripts choose an available port automatically. Keep existing servers running; use a new instance only when needed. A different port creates a different browser origin and a separate local photo library. See the [sample quickstart](../README.md#try-it-locally) or [photo-review guide](usage.md#review-photos) for the next steps.

## Verify

```sh
pnpm build
```

This checks JavaScript syntax and UI wiring, core extraction/streaming/price validation, unit-price ranking, exact/similar matching, buy guidance, query/catalog separation, persisted catalog queue states, saved-only matching, server-only API credentials, complete-pair gating, location proximity rules, provenance migration, batch corrections, atomic storage writes and the allowlisted Infisical launcher. GitHub CI runs the same checks. No live model request is needed for tests or builds. Dependencies retain a seven-day age hold, blocked exotic subdependencies and disabled install scripts; the app currently has no package dependencies.

## Layout

- `public/`: framework-free mobile UI, extraction prompts and core helpers. See the [analysis and cache policy](usage.md#review-photos) and [browser storage schema](usage.md#locations-and-provenance).
- `public/brand/`: native ImageGen source artwork, logo, text-free icon, favicons, web manifest and 1200×630 social image; `manifest.json` lists export dimensions. The header and page metadata use these assets. Root `logo.png` is the trimmed README logo.
- `server/analyze.js`: fixed model and prompts, bounded input, same-origin checks and streaming proxy.
- `public/comparison.js`: local saved-product identity, pack normalization, ranking and buy guidance.
- `public/workflow.js`: catalog job status, resumption and review/completion rules. Queries use the crop-details mode of `/api/analyze`; full-photo detection belongs to explicitly started catalog jobs. There is no retailer-search endpoint.
- `api/index.js`: Vercel Web Standard Function adapter.
- `server.mjs`: local HTTP server using the same API implementation.
- `scripts/infisical/`: named-secret launcher and credential-free tests.
- `tests/`: core and API regression checks.
