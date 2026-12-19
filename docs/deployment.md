# Deployment

The opt-in local Agent Vault commands cover loopback development only. Production
and Preview retain the hosted OpenRouter credential and delivery flow below.

[Back to the README](../README.md)

Open [Shelfer](https://shelfer.tsilva.eu) using your authorized Vercel account.

Keep the proxied CNAME for `shelfer` pointed at the Vercel-provided target `eebe8d57c5a357f1.vercel-dns-017.com`. If reconnecting, query Vercel for the current recommended target before changing DNS.

The public GitHub repository is [tsilva/shelfer](https://github.com/tsilva/shelfer). Vercel project **shelfer** belongs to **tsilvas-projects**. Node 24 serves `public/` and the shared Node Function in `api/index.js`; there is no Sites Worker or Sites identity in this repository. Main pushes run GitHub CI. Successful main-push CI completion starts Production delivery, which rechecks exact-commit CI and secret scanning, syncs the pinned production key from Infisical, then builds and verifies a prebuilt release of that exact commit. Vercel automatic Git deployments are disabled to prevent a deployment racing the secret sync.

Keep **Vercel Authentication enabled for all deployments**, including production. Crop verification and explicit photo cataloging use the protected `/api/analyze` endpoint. Price comparisons use only browser-local saved observations; there is no retailer-search endpoint or additional provider configuration. Catalog queues are browser-side: background work continues while the app is open, and interrupted jobs can be resumed explicitly later. They are not hosted background workers.

`OPENROUTER_API_KEY` is a Production-only Vercel secret from the isolated `shelfer-production` Infisical project (`ea2c33a6-2de2-45c1-963b-07bd8c2a0eec`), Production `/`. It is separate from development and uses `deepseek/deepseek-v4.1-flash-1017`. Development routes through AgentBridge instead. Missing hosted credentials fail closed; hosted requests never use AgentBridge. Preview requires its own key or uses the credential-free sample. GitHub Actions reads this key through short-lived Infisical OIDC authentication and updates only the matching write-only Vercel Production variable. Duplicate or combined environment targets stop delivery; Preview and Development variables are preserved. Do not disable deployment protection or add public custom domains without an application authentication design.

## Production secret delivery

Successful main-push `CI` completion triggers `.github/workflows/production-delivery.yml` through `workflow_run`. The workflow runs the committed-secret scan, then calls the trusted workflow in public `tsilva/.github`, pinned to a reviewed full commit SHA. The trusted job checks out only the shared implementation, rechecks successful CI for the exact current main commit, and syncs its fixed Production allowlist.

After sync succeeds, the pinned prebuilt workflow builds the app and function on a GitHub Actions runner. The runtime OpenRouter key stays in Vercel Production. The workflow stages the artifact without assigning domains, checks the READY prebuilt deployment against the exact commit and Actions run, and rechecks the tip of `main` before promotion. It reports success after the protected `shelfer.tsilva.eu` alias points to the same deployment ID. The delivery log records the staged ID and Production alias verification.

The shared workflow delivers `PUBLIC_GA_MEASUREMENT_ID` as public Production
Config from the same vault. GA4 loads only after a visitor enables it on the
production hostname. The dedicated stream has enhanced measurement off and
receives a site-root page view.

Infisical remains the source of application secrets. The shared GitHub reader has Viewer access to the assigned production vaults, and the completed rollout requires its server-side OIDC policy to match the exact approved reusable workflow revision, caller repository IDs, owner ID, main branch and Production context. The trusted `apps.json` selects the source vault and destination from the immutable caller repository ID; app files and inputs cannot change that mapping. The reader itself can access all assigned vaults inside the trusted job. Its token and fetched values never leave that job. The Vercel deployment credential remains in this repository's GitHub Production environment.

The pinned shared source and [trust contract](https://github.com/tsilva/.github/blob/9676c4fb2e8088288a17820e7e674f0070c2a6a4/.github/actions/production-delivery/README.md) are authoritative. App repositories retain only the pinned caller workflow. Source/destination mappings, credential handling and boundary tests are maintained centrally; no app code executes in the privileged job.

The workflow does not run on pull requests or forks, export `.env` files, upload secret artifacts, delete secret variables, or change preview/development variables. All required source keys and destination targets are checked before writes. Failed CI or sync prevents deployment. Existing production remains live on failure.

Automatic secret-change delivery uses a standalone Cloudflare Worker with a private GitHub App, independent of application deployments. Each vault's signed General webhook is restricted to `prod`, `/`, and `secrets.modified`. The relay receives event metadata and never fetches application secrets. It verifies raw-body HMACs and timestamps, stores pending routing metadata durably, coalesces bursts and retries dispatches during GitHub outages. A per-repository installation token starts only the fixed entry workflow on `main`. The relay endpoint is `https://production-deployment-relay.tsilva-production-delivery.workers.dev/infisical`. Webhook activation and per-app live verification are required before calling the automatic path operational.

Use **Actions → Production delivery → Run workflow → main** to deploy again after CI has passed for the exact current commit. A relay acknowledgement confirms durable acceptance, and a GitHub dispatch acknowledgement confirms that the run was accepted. Check the matching delivery log for staging and alias verification. Deployment credentials expire after one year and need rotation before expiry.

Native Infisical syncs are disabled after this workflow has successfully replaced them. Updating a deployment credential in GitHub does not replace application keys in Infisical.

The pinned broker reads `VERCEL_TOKEN` from Infisical project `shelfer-vercel-broker` (`prod`, root) through GitHub OIDC on main. Rotate it before October 15, 2027. Vercel Authentication remains required on every deployment.

An authenticated Vercel CLI can inspect the existing project when diagnosing a deployment:

```sh
vercel link --scope tsilvas-projects --project shelfer
vercel project inspect --non-interactive
```

Browser storage is origin-specific. Observations saved in the earlier Sites prototype remain there; exporting from that origin preserves a portable copy. This migration does not move browser data automatically.

Production delivery classifies public settings through the pinned `configNames` list; all other allowlisted values remain write-only Secrets. Vercel’s Require Separate Values policy stays enabled: real Production secrets must differ from non-production values. Existing variables are updated by their exact Production IDs. A legacy Secret explicitly listed as public configuration is replaced only in Production because Vercel cannot convert it to Config in place; Preview and Development rows are preserved. Provider responses and credential values are never logged. A failed sync holds deployment; rerun delivery after fixing the named key at its source.

Automatic delivery checks the CI workflow path, immutable repository IDs, exact
current main SHA, run ID and rerun attempt. Manual and relay dispatches fail
immediately unless the latest exact-commit CI has already succeeded. Stale,
failed or forked CI cannot authorize production delivery.

## Protected delivery through Cloudflare

Keep Vercel Authentication enabled on `shelfer.tsilva.eu`.
The repository is public, but the deployed app requires Vercel sign-in.
Set both `Cloudflare-CDN-Cache-Control` and `CDN-Cache-Control` to
`no-store` on every path in `vercel.json`, including static files.

After deployment or rollback, request `/` and a same-origin path twice without
cookies or redirect following. Both must redirect to Vercel SSO with
`Cache-Control: no-store`. Reject a cache hit, a challenge or public content.

## Public assets behind a protected application

Keep Vercel Authentication enabled on all deployments. The shared release
workflow publishes the following files to `assets-shelfer.tsilva.eu`
using immutable release URLs. Browser modules and styles are public.
Keep library data and authenticated requests on the application side.

Require matching asset hashes, CORS and cache headers before promotion.
After deployment or rollback, verify signed-in rendering and CDN cache hits.
Signed-out visits to the app must still redirect to Vercel SSO with
`no-store` and no shared cache hit. Retain prior assets for rollback.
