<p align="center">
  <img src="logo.png" alt="Shelfer" width="240">
  <br>
  <!-- repo-tagline:start -->
  <strong>📸 Turn shelf photos into product and price records 🛒</strong>
  <!-- repo-tagline:end -->
</p>

# Shelfer

Shelfer helps shoppers judge a shelf price against their own saved observations. **Query** is photo → finger-drawn box → Submit → price-ranked matches and buy guidance. **Catalog** is a separate stage: store photos now, bulk-process them in the background or later, then review and Save verified product-and-price observations. **History** tracks those prices across stores and time.

## Try it locally

Use **Node 24** and **pnpm 10.33.0**, then run these commands from the repository root:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev:sample
```

Open the `Local: http://127.0.0.1:<port>` URL printed in the terminal; the server chooses an available port automatically. Keep using that URL for this session.

1. Tap **Try a sample →**. No extraction starts yet.
2. Draw one box around a product and its matching price tag, then tap **Submit query**. The comparison uses only saved observations; an empty catalog produces an empty match list.
3. Open **Catalog**, select the sample photo and tap **Catalog selected**. Review its results and Save the observations you want to keep. Query the photo again to compare against that catalog; **History** shows the saved prices and stores.

The sample uses an illustrated shelf and scripted results. It works when the header says **AI unavailable** and does not measure model accuracy or latency.

## Use your own photos

For real photo analysis, follow the [provider setup](docs/development.md#run-locally) using the human Infisical CLI login and pinned project. That path also requires Python 3. Choose a store, then use **Take a photo** or **Choose photos**. JPG, PNG and WebP are supported, up to 20 MB per photo and eight photos per selection. Original photos are stored before any query or cataloging request.

Draw a box with your finger around the product and price tag, then **Submit query**. The crop is checked before results appear; drawing alone makes no model request. Exact products and similar alternatives from saved observations are labelled separately and ranked by comparable prices. Queries leave the observation catalog unchanged. Saving belongs to the Catalog stage.

In **Catalog**, select stored photos and start bulk extraction separately. It runs while the app is open, lets you keep querying, and can be paused. Unfinished jobs can be resumed explicitly after reload. Review and Save verified pairs to make them available to future queries. Importing a photo never starts cataloging.

Photo verification and catalog extraction send analysis copies through the server to OpenRouter and consume account credits. Saved-price matching runs locally. The API key stays on the server. See [query and catalog details](docs/usage.md#review-photos).

## Keep the context

- **Catalog** preserves original uploads and processing history, including photos that have not been processed. Download originals separately for a backup.
- **Store corrections** can apply to one photo or its import batch. Start with six curated Espinho branches or add another location; nearby suggestions remain optional.
- **History** groups saved observations by product and pack, preserving each store, import date, price and offer conditions. **Export** downloads the observation records and provenance as JSON.

Your library lives in this browser's storage, with no account sync or cloud image backup. Clearing site data or browser eviction can remove records. Different devices and origins—including a new local server port—have separate libraries. See [storage, location and migration details](docs/usage.md#locations-and-provenance).

## Further reading

- [Using Shelfer](docs/usage.md): querying, bulk cataloging, original downloads, locations and storage.
- [Development](docs/development.md): real-photo setup, secret handling, verification with `pnpm build` and source layout.
- [Deployment](docs/deployment.md): hosted URLs, Vercel access, domains and production configuration. All deployments require Vercel Authentication because it protects the shared model endpoint.

## Model environments

Development uses AgentBridge with an optional gateway token from the pinned development Infisical project. Production calls OpenRouter directly with its separate `shelfer-production` key and `deepseek/deepseek-v4.1-flash-1017`. GitHub Actions syncs the production key before deploying each main push; key-only rotations use the Production delivery workflow. See [development](docs/development.md) and [deployment](docs/deployment.md) for the access boundaries and sync setup.

Production secrets are delivered through the pinned shared GitHub Actions workflow. The standalone signed Infisical relay triggers synchronization and deployment; see [production delivery](docs/deployment.md) for scope and recovery.

Production delivery keeps Vercel secret isolation enabled and distinguishes public configuration from private credentials; see [production delivery](docs/deployment.md).

## License

[MIT License](LICENSE).
