# Shelfer

Preserve the phone-first photo → verified product-and-price crop → review → Save
flow. Only complete, verified pairs may become visible boxes or saved
observations. Keep extraction prompts and cache version in sync.

Use pnpm and Node 24 on the current branch. Run `pnpm build` before publishing.
Use `pnpm dev --port auto`; never restart another running server. A different
port is a different browser origin and does not migrate saved observations.

Development can use an explicitly configured AgentBridge environment; without
one, the sample server remains offline. Keep credentials server-only, out of
logs, committed files and browser bundles. Production uses its separate
OpenRouter deployment credential. Keep deployment protection enabled.

Preserve the seven-day dependency age hold and blocked exotic subdependencies.
Update user documentation when commands or behavior change.
