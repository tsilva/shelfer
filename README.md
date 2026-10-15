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

- Choose a store in the always-visible picker, then add JPG, PNG or WebP photos, up to 20 MB each and eight per selection. Each selection is a batch; every scan and approved observation links to its source photo and store. Analysis starts automatically after the original file is stored successfully.
- A crop appears only after the model confirms a product AND its matching price tag. Missing, uncertain, mismatched and one-sided detections remain hidden. Manual crops use the same rule.
- Review the combined image, name, price, size and unit price. Offer conditions stay visible. Save approves that observation; Edit opens corrections. Cancel discards the draft, and Save all skips open drafts.
- The store can be changed at any time from Scan or Photos. A correction updates that photo’s scans and saved observations in the batch atomically. The picker can optionally apply the correction to every photo in the import batch; photos from different shops can otherwise keep distinct stores. Different import batches remain separate, even when they contain the same original photo.
- More contains drawing, analysis, original-download and rescan controls. Tap a crop or View photo to inspect the preview. Adjust or remove an unapproved crop inside Edit.
- Photos keeps original file bytes, previews and scan history across reloads, including photos with zero detected products or failed analysis. Rescan always reads the preserved original into a new scan; previous scans and approvals remain available. Download original gives you the exact uploaded file, including any embedded metadata.
- Earlier app versions stored only resized previews. Their scans and approvals migrate without claiming an original exists; reimport the original file to preserve it.
- Saved records persist in this browser's IndexedDB. Export downloads their JSON. Editing a saved item preserves its previous record until Save succeeds.

Real photos and their crops go through the server to OpenRouter using `deepseek/deepseek-v4.1-flash`; requests consume the configured account's credits. The key never reaches the browser. Original files remain in browser storage; only analysis copies are sent to the model. Analysis images are resized to 2200px, detection uses a 1600px version, and API requests are capped at 4 MiB to stay below Vercel's request-body limit. Provider, timeout and validation errors remain visible. The sample is scripted and does not measure AI accuracy or latency.

Exact-photo SHA-256 caching reuses completed scans under extraction pipeline version 6. A lightweight visual descriptor can suggest a prior identity; it never reuses an old price or approves a match. It is not a learned embedding. Reimporting the same file can reuse a completed extraction, with new observation IDs and the new batch’s store; Rescan bypasses that cache. The UI revision is separate from the pipeline cache.

## Locations and provenance

The seed catalogue covers six verified chain branches in **Espinho municipality, Aveiro district, Portugal**: Continente Bom Dia, Lidl, Mercadona, Pingo Doce Rua 21, Pingo Doce Fosforeira and My Auchan 23. This is a curated starting list, not a live or exhaustive business directory. Add another location using its name and address in the picker. Stable location IDs are separate from photo and scan IDs. Sources, coordinates and the check date are maintained in [`public/locations.js`](public/locations.js); the picker credits OpenStreetMap for the Mercadona coordinates. Other coordinates come from retailer store pages. No retailer search runs while scanning.

**Use nearby** requests one current position through the browser’s permission prompt. With permission already granted, a suggestion runs on page load. The app calculates distances locally; it does not send or persist the device’s GPS coordinates. It selects automatically only within 250 m, with accuracy at most 100 m and enough separation from the next branch to exceed the uncertainty (at least 30 m, otherwise twice the reported accuracy). Ambiguous, distant, denied or unavailable fixes fall back to manual selection. A late result cannot overwrite a manual choice or a different active batch. Current position does not establish where an old photo was taken: proximity selections are explicitly marked as suggestions and can be corrected.

IndexedDB schema version 2 stores `locations`, `photos` (original Blob and preview), `scans` (batch/store/photo references, timestamps and verified extraction results) and `approved` observations. The old `captures` cache remains for non-destructive migration. Photo SHA-256 is computed from the original bytes. `capturedAt` is the import timestamp retained for compatibility, not an inferred EXIF capture date; `scannedAt` records each analysis run. The JSON export includes location metadata, scan provenance and approved items; original images are downloaded separately.

Everything is **local to this browser and origin**, with no account sync or cloud image backup. Clearing site data, browser eviction or changing devices can remove access. Storage failures prevent a new upload from starting analysis; a later scan-cache failure is shown without deleting its preserved original. Download originals to keep an independent backup. The custom hostname and Vercel hostname have separate photo libraries.

## Verify

```sh
pnpm build
```

This checks JavaScript syntax and UI wiring, core extraction/streaming/price validation, server-only API credentials, complete-pair gating, location proximity rules, provenance migration, batch corrections, atomic storage writes and the allowlisted Infisical launcher. GitHub CI runs the same checks. No live model request is needed for tests or builds. Dependencies retain a seven-day age hold, blocked exotic subdependencies and disabled install scripts; the app currently has no package dependencies.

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
