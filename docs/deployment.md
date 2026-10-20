# Deployment

[Back to the README](../README.md)

Open [Shelfer](https://shelfer.tsilva.eu) using your authorized Vercel account. The original [Vercel hostname](https://shelfer-tau.vercel.app) remains available.

Cloudflare manages the `tsilva.eu` DNS zone. The `shelfer` record is a DNS-only CNAME to the Vercel-provided target `eebe8d57c5a357f1.vercel-dns-017.com`; Vercel serves HTTPS and maps the hostname to the production deployment. Keep Vercel Authentication enabled for the custom hostname as well. If reconnecting, query Vercel for the current recommended target before changing DNS.

The GitHub repository is private at [tsilva/shelfer](https://github.com/tsilva/shelfer). Vercel project **shelfer** belongs to **tsilvas-projects**. Node 24 serves `public/` and the shared Node Function in `api/index.js`; there is no Sites Worker or Sites identity in this repository. Main pushes run GitHub CI and the Production delivery workflow. Delivery waits for successful CI and secret scanning, syncs the pinned production key from Infisical, then deploys and verifies that exact commit. Vercel automatic Git deployments are disabled to prevent a deployment racing the secret sync.

Keep **Vercel Authentication enabled for all deployments**, including production. Crop verification and explicit photo cataloging use the protected `/api/analyze` endpoint. Price comparisons use only browser-local saved observations; there is no retailer-search endpoint or additional provider configuration. Catalog queues are browser-side: background work continues while the app is open, and interrupted jobs can be resumed explicitly later. They are not hosted background workers.

`OPENROUTER_API_KEY` is a Production-only Vercel secret from the isolated `shelfer-production` Infisical project (`ea2c33a6-2de2-45c1-963b-07bd8c2a0eec`), Production `/`. It is separate from development and uses `deepseek/deepseek-v4.1-flash`. Development routes through AgentBridge instead. Missing hosted credentials fail closed; hosted requests never use AgentBridge. Preview requires its own key or uses the credential-free sample. GitHub Actions reads this key through short-lived Infisical OIDC authentication and updates only the matching write-only Vercel Production variable. Duplicate or combined environment targets stop delivery; Preview and Development variables are preserved. Do not disable deployment protection or add public custom domains without an application authentication design.

## Production secret delivery

The pinned source and destination IDs and `OPENROUTER_API_KEY` allowlist live in `.github/scripts/production-delivery.json`. The shared GitHub production reader has Viewer access to the isolated production vault. Its OIDC trust is restricted to approved repository IDs, main, the Production environment, and the production-delivery workflow. Sessions expire after 15 minutes; no human Infisical login or OpenRouter key is stored in GitHub.

The GitHub **Production** environment permits only main and holds a `VERCEL_TOKEN` scoped to the Shelfer project. The token expires October 15, 2027; rotate before expiry. The delivery script checks the Vercel team, project, and linked GitHub repository before writing. Failed CI, missing source keys, or failed sync keep the existing deployment live. Forks and pull requests cannot deliver production credentials.

Sync and deployment run automatically on every main push. After a key-only change in Infisical, run **Actions → Production delivery → Run workflow → main** to sync it and deploy with the new value. Secret edits alone do not trigger Actions; there is no native Vercel connection, schedule, or competing sync. Do not manually deploy before the sync succeeds.

An authenticated Vercel CLI can inspect the existing project when diagnosing a deployment:

```sh
vercel link --scope tsilvas-projects --project shelfer
vercel project inspect --non-interactive
```

Browser storage is origin-specific. Observations saved in the earlier Sites prototype remain there; exporting from that origin preserves a portable copy. This migration does not move browser data automatically.

Production delivery classifies public settings through the pinned `configNames` list; all other allowlisted values remain write-only Secrets. Vercel’s Require Separate Values policy stays enabled: real Production secrets must differ from non-production values. Existing variables are updated by their exact Production IDs. A legacy Secret explicitly listed as public configuration is replaced only in Production because Vercel cannot convert it to Config in place; Preview and Development rows are preserved. Provider responses and credential values are never logged. A failed sync holds deployment; rerun delivery after fixing the named key at its source.
