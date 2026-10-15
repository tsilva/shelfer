# Deployment

[Back to the README](../README.md)

Open [Shelfer](https://shelfer.tsilva.eu) using your authorized Vercel account. The original [Vercel hostname](https://shelfer-tau.vercel.app) remains available.

Cloudflare manages the `tsilva.eu` DNS zone. The `shelfer` record is a DNS-only CNAME to the Vercel-provided target `eebe8d57c5a357f1.vercel-dns-017.com`; Vercel serves HTTPS and maps the hostname to the production deployment. Keep Vercel Authentication enabled for the custom hostname as well. If reconnecting, query Vercel for the current recommended target before changing DNS.

The GitHub repository is private at [tsilva/shelfer](https://github.com/tsilva/shelfer). Vercel project **shelfer** belongs to **tsilvas-projects**. Node 24 serves `public/` and the shared Node Function in `api/index.js`; there is no Sites Worker or Sites identity in this repository. Main pushes are connected to Vercel, and `pnpm build` runs the application checks before deployment. GitHub CI separately verifies pushes and pull requests.

Keep **Vercel Authentication enabled for all deployments**, including production. Crop verification and explicit photo cataloging use the protected `/api/analyze` endpoint. Price comparisons use only browser-local saved observations; there is no retailer-search endpoint or additional provider configuration. Catalog queues are browser-side: background work continues while the app is open, and interrupted jobs can be resumed explicitly later. They are not hosted background workers.

`OPENROUTER_API_KEY` is a Production-only Vercel secret from the isolated `shelfer-production` Infisical project (`ea2c33a6-2de2-45c1-963b-07bd8c2a0eec`), Production `/`. It is separate from development and uses `deepseek/deepseek-v4.1-flash`. Development routes through AgentBridge instead. Missing hosted credentials fail closed; hosted requests never use AgentBridge. Preview requires its own key or uses the credential-free sample. The production value was copied directly from this vault into the project’s write-only Vercel Production secret. The existing organization `vercel-sync` connection currently lists no accessible projects or teams, so continuous Infisical sync is not configured. Until that connection is refreshed, rotate by updating this vault and the matching Production variable, then redeploy. Any future sync must target only this project’s Production environment. Do not disable deployment protection or add public custom domains without an application authentication design.

With an authenticated Vercel CLI, link explicitly to the existing project before deploying:

```sh
vercel link --scope tsilvas-projects --project shelfer
vercel project inspect --non-interactive
vercel --prod
```

Browser storage is origin-specific. Observations saved in the earlier Sites prototype remain there; exporting from that origin preserves a portable copy. This migration does not move browser data automatically.
