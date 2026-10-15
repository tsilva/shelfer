# Deployment

[Back to the README](../README.md)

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
