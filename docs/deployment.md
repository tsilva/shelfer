# Deployment

The opt-in local Agent Vault commands cover loopback development only. Production
and Preview retain the hosted OpenRouter credential and delivery flow below.

[Back to the README](../README.md)

Open [Shelfer](https://shelfer.tsilva.eu) using your authorized Vercel account. The original [Vercel hostname](https://shelfer-tau.vercel.app) remains available.

Cloudflare manages the `tsilva.eu` DNS zone. The `shelfer` record is a DNS-only CNAME to the Vercel-provided target `eebe8d57c5a357f1.vercel-dns-017.com`; Vercel serves HTTPS and maps the hostname to the production deployment. Keep Vercel Authentication enabled for the custom hostname as well. If reconnecting, query Vercel for the current recommended target before changing DNS.

The GitHub repository is private at [tsilva/shelfer](https://github.com/tsilva/shelfer). Vercel project **shelfer** belongs to **tsilvas-projects**. Node 24 serves `public/` and the shared Node Function in `api/index.js`; there is no Sites Worker or Sites identity in this repository. Main pushes run GitHub CI. Successful main-push CI completion starts Production delivery, which rechecks exact-commit CI and secret scanning, syncs the pinned production key from Infisical, then deploys and verifies that exact commit. Vercel automatic Git deployments are disabled to prevent a deployment racing the secret sync.

Keep **Vercel Authentication enabled for all deployments**, including production. Crop verification and explicit photo cataloging use the protected `/api/analyze` endpoint. Price comparisons use only browser-local saved observations; there is no retailer-search endpoint or additional provider configuration. Catalog queues are browser-side: background work continues while the app is open, and interrupted jobs can be resumed explicitly later. They are not hosted background workers.

`OPENROUTER_API_KEY` is a Production-only Vercel secret from the isolated `shelfer-production` Infisical project (`ea2c33a6-2de2-45c1-963b-07bd8c2a0eec`), Production `/`. It is separate from development and uses `deepseek/deepseek-v4.1-flash-1017`. Development routes through AgentBridge instead. Missing hosted credentials fail closed; hosted requests never use AgentBridge. Preview requires its own key or uses the credential-free sample. GitHub Actions reads this key through short-lived Infisical OIDC authentication and updates only the matching write-only Vercel Production variable. Duplicate or combined environment targets stop delivery; Preview and Development variables are preserved. Do not disable deployment protection or add public custom domains without an application authentication design.

## Production secret delivery

Successful main-push `CI` completion triggers `.github/workflows/production-delivery.yml` through `workflow_run`. After secret scanning, it calls the trusted workflow in public `tsilva/.github`, pinned to a reviewed full commit SHA. The privileged job checks out only the shared implementation, rechecks the same latest main commit's already successful CI, syncs its fixed Production allowlist, and submits that exact commit with a trusted delivery receipt. It then exits while Vercel builds. Vercel's automatic Git deployments remain disabled so they cannot race synchronization.

Vercel's authenticated `vercel.deployment.success` event starts a separate,
read-only completion job after automatic promotion. The pinned verifier checks
Vercel's immutable bot ID, repository and project, Production, current main SHA,
the same successful CI run/attempt, the original delivery run/attempt and shared
revision, READY state and domain assignment. The pinned Production aliases must
point to that exact deployment ID; payload URLs and aliases are not trusted.
Failure events never report READY. Completion cannot access Infisical, sync keys
or create deployments, and it imports no application code, artifacts or caches.

Submission success confirms only that Vercel accepted the request. Live delivery
requires the completion job's `Production READY` result. Submission retains
Production environment restrictions without creating a premature GitHub
deployment record; completion creates the verified record. Each phase uses a
fixed lightweight hosted runner. They have separate concurrency groups so a
callback cannot replace a queued submission. Per-job billing rounding applies.

The committed-secret scan remains a required predecessor of submission, and
existing application/security CI must succeed for the exact commit. Completion
rechecks that same successful CI and trusted receipt; it does not rerun app code.
No Vercel protection, Infisical scope, old policy pin or source allowlist changes.


Infisical remains the source of application secrets. Development uses the existing human CLI login. The shared GitHub reader has Viewer access to the assigned production vaults, and the completed rollout requires its server-side OIDC policy to match the exact approved reusable workflow revision, caller repository IDs, owner ID, main branch and Production context. The trusted `apps.json` selects the source vault and destination from the immutable caller repository ID; app files and inputs cannot change that mapping. The reader itself can access all assigned vaults inside the trusted job. Its token and fetched values never leave that job. The Vercel deployment credential remains in this repository's GitHub Production environment.

The pinned shared source and [trust contract](https://github.com/tsilva/.github/blob/a20dac1368cedf94bf81e0af5eb38f844a924240/.github/actions/production-delivery/README.md) are authoritative. App repositories retain only the pinned caller workflow. Source/destination mappings, credential handling and boundary tests are maintained centrally; no app code executes in the privileged job.

The workflow does not run on pull requests or forks, export `.env` files, upload secret artifacts, delete secret variables, or change preview/development variables. All required source keys and destination targets are checked before writes. Failed CI or sync prevents deployment. Existing production remains live on failure.

Automatic secret-change delivery uses a standalone Cloudflare Worker with a private GitHub App, independent of application deployments. Each vault's signed General webhook is restricted to `prod`, `/`, and `secrets.modified`. The relay receives event metadata and never fetches application secrets. It verifies raw-body HMACs and timestamps, stores pending routing metadata durably, coalesces bursts and retries dispatches during GitHub outages. A per-repository installation token starts only the fixed entry workflow on `main`. The relay endpoint is `https://production-deployment-relay.tsilva-production-delivery.workers.dev/infisical`. Webhook activation and per-app live verification are required before calling the automatic path operational.

Use **Actions → Production delivery → Run workflow → main** with an empty `verify_deployment_id` to deploy again. To recover a lost completion event without syncing or redeploying, provide its exact deployment ID for one read-only verification. Only a current, trusted event-driven receipt with successful CI is accepted; legacy or superseded deployments are rejected. A relay acknowledgement confirms durable acceptance, and a GitHub dispatch acknowledgement confirms only that the run was accepted. Neither confirms deployment success. There is no polling schedule. Deployment credentials expire after one year and need rotation before expiry.

Native Infisical syncs are disabled after this workflow has successfully replaced them. Updating a deployment credential in GitHub does not replace application keys in Infisical.

The project-scoped `VERCEL_TOKEN` remains in the GitHub **Production** environment, restricted to main; rotate it before October 15, 2027. Vercel Authentication remains required on every deployment.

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

Completion verifies both existing Production aliases: `shelfer.tsilva.eu` and `shelfer-tau.vercel.app`. Vercel Authentication remains required on every deployment.
