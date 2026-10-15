# Shelfer

Preserve the phone-first photo → verified product-and-price crop → review → Save flow. Only complete, verified pairs may become visible boxes or saved observations. Keep extraction prompts and cache version in sync when changing that policy.

Use pnpm and Node 24. Work on the current branch. Run `pnpm build` before publishing; it checks UI wiring, core/API behavior and the secret launcher. Use `pnpm dev --port auto` with the human Infisical CLI login, or `pnpm dev:sample` without provider access. Never restart another running server.

Load only `OPENROUTER_API_KEY` from the pinned `.infisical.json` project's dev root. Keep values in memory; never export all secrets, log credentials, put keys in the frontend, or commit dotenv files. Vercel stores the production copy as a sensitive environment variable. Keep deployment protection enabled on every deployment; the shared model endpoint has no separate application login.

Preserve the seven-day dependency age hold and blocked exotic subdependencies. Frontend observations remain browser-local; changing origin does not migrate existing browser records. Update README and deployment documentation when commands or behavior change.
