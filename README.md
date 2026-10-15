<p align="center">
  <!-- repo-tagline:start -->
  <strong>📸 Turn shelf photos into verified product and price records 🛒</strong>
  <!-- repo-tagline:end -->
</p>

# Shelfer

A small phone-first app for shelf photos. Add photos, review crops containing a product and its matching price tag, and save the observations you approve. There are no retailer searches or live price comparisons.

## Run locally

Use Node 24, pnpm 10.33.0, and the logged-in human [Infisical CLI](https://infisical.com/docs/cli/overview).

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm secrets:check
pnpm dev --port auto
```

Open the printed loopback URL. The launcher reads only `OPENROUTER_API_KEY` from the existing `shelf-scan` Infisical project (`77d395b6-7a0d-454e-906d-da4b53dc3817`), `dev`, root `/`, into process memory. It never creates a dotenv export. The project is pinned in `.infisical.json`; other app credentials are not read. `pnpm dev:sample` runs without Infisical and supports the illustrated, scripted sample. Alternatively, a process with the key already in its environment can run `pnpm dev:app`.

## Review photos

- Add JPG, PNG or WebP photos, up to 20 MB each and eight per selection. Analysis starts automatically.
- A crop appears only after the model confirms a product AND its matching price tag. Missing, uncertain, mismatched and one-sided detections remain hidden. Manual crops use the same rule.
- Review the combined image, name, price, size and unit price. Offer conditions stay visible. Save approves that observation; Edit opens corrections. Cancel discards the draft, and Save all skips open drafts.
- More contains store/location, drawing and rescan controls. Tap the crop or View photo to inspect the original. Adjust or remove an unapproved crop inside Edit.
- Saved records persist in this browser's IndexedDB. Export downloads their JSON. Editing a saved item preserves its previous record until Save succeeds.

Real photos and their crops go through the server to OpenRouter using `deepseek/deepseek-v4.1-flash`; requests consume the configured account's credits. The key never reaches the browser. Images are resized to 2200px, detection uses a 1600px version, and API requests are capped at 4 MiB to stay below Vercel's request-body limit. Provider, timeout and validation errors remain visible. The sample is scripted and does not measure AI accuracy or latency.

Exact-photo SHA-256 caching reuses completed scans under extraction pipeline version 6. A lightweight visual descriptor can suggest a prior identity; it never reuses an old price or approves a match. It is not a learned embedding. The UI revision is separate from the pipeline cache.

## Verify

```sh
pnpm build
```

This checks JavaScript syntax and UI wiring, core extraction/streaming/price validation, server-only API credentials, complete-pair gating and the allowlisted Infisical launcher. GitHub CI runs the same checks. No live model request is needed for tests or builds. Dependencies retain a seven-day age hold, blocked exotic subdependencies and disabled install scripts; the app currently has no package dependencies.

## Deploy

Open [Shelfer](https://shelfer.tsilva.eu) using your authorized Vercel account. The original [Vercel hostname](https://shelfer-tau.vercel.app) remains available.

Cloudflare manages the `tsilva.eu` DNS zone. The `shelfer` record is a DNS-only CNAME to the Vercel-provided target `eebe8d57c5a357f1.vercel-dns-017.com`; Vercel serves HTTPS and maps the hostname to the production deployment. Keep Vercel Authentication enabled for the custom hostname as well. If reconnecting, query Vercel for the current recommended target before changing DNS.

The GitHub repository is private at [tsilva/shelfer](https://github.com/tsilva/shelfer). Vercel project **shelfer** belongs to **tsilvas-projects**. Node 24 serves `public/` and the shared Node Function in `api/index.js`; there is no Sites Worker or Sites identity in this repository. Main pushes are connected to Vercel, and `pnpm build` runs the application checks before deployment. GitHub CI separately verifies pushes and pull requests.

Keep **Vercel Authentication enabled for all deployments**, including production. The model API relies on that access boundary. `OPENROUTER_API_KEY` is a production-only sensitive variable, copied from the named Infisical secret during setup. Preview deployments have no provider key and can use the sample. Rotation requires updating the production variable and redeploying; this is not continuous secret synchronization. Do not disable deployment protection or add public custom domains without an application authentication design.

With an authenticated Vercel CLI, link explicitly to the existing project before deploying:

```sh
vercel link --scope tsilvas-projects --project shelfer
vercel project inspect --non-interactive
vercel --prod
```

Browser storage is origin-specific. Observations saved in the earlier Sites prototype remain there; exporting from that origin preserves a portable copy. This migration does not move browser data automatically.

## Layout

- `public/`: framework-free mobile UI, extraction prompts and core helpers.
- `server/analyze.js`: fixed model and prompts, bounded input, same-origin checks and streaming proxy.
- `api/index.js`: Vercel Web Standard Function adapter.
- `server.mjs`: local HTTP server using the same API implementation.
- `scripts/infisical/`: named-secret launcher and credential-free tests.
- `tests/`: core and API regression checks.
