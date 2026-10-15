<p align="center">
  <img src="logo.png" alt="Shelfer" width="240">
  <br>
  <!-- repo-tagline:start -->
  <strong>📸 Turn shelf photos into product and price records 🛒</strong>
  <!-- repo-tagline:end -->
</p>

# Shelfer

Shelfer helps shoppers keep a record of products and prices spotted in stores. Add a shelf photo from your phone, review a crop showing each product with its matching price tag, and save the observations you approve. Start with the illustrated sample below to try the complete workflow without an API key.

## Try it locally

Use **Node 24** and **pnpm 10.33.0**, then run these commands from the repository root:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev:sample
```

Open the `Local: http://127.0.0.1:<port>` URL printed in the terminal; the server chooses an available port automatically. Keep using that URL for this session.

1. Tap **Try a sample →** and wait for the product cards to appear.
2. Review a product together with its price tag, then tap **Save**.
3. Open **Saved** to see your approved observation—for example, whole milk, 1 L, at €0.99.

The sample uses an illustrated shelf and scripted results. It works when the header says **AI unavailable** and does not measure model accuracy or latency.

## Use your own photos

For real photo analysis, follow the [provider setup](docs/development.md#run-locally) using the human Infisical CLI login and the pinned project. That path also requires Python 3. Then choose a store, tap **Add photo**, and include both the products and their price tags. JPG, PNG and WebP are supported, up to 20 MB per photo and eight photos per selection.

Only crops that pass the product-and-matching-price check appear for review, including crops you draw manually. Check the name, price, size, unit price and offer conditions before saving; use **Edit** to correct details. These are observations from your photos, with no retailer search or live price comparison.

Real analysis sends resized photos and crops through the server to OpenRouter and consumes the configured account's credits. The API key stays on the server. See [analysis and caching details](docs/usage.md#review-photos).

## Keep the context

- **Photos** preserves original uploads and scan history, including scans with no detected products. Download originals separately for a backup.
- **Store corrections** can apply to one photo or its import batch. Start with six curated Espinho branches or add another location; nearby suggestions remain optional.
- **Saved** keeps approved observations linked to their source photo, scan and store. **Export** downloads the observation records and provenance as JSON.

Your library lives in this browser's storage, with no account sync or cloud image backup. Clearing site data or browser eviction can remove records. Different devices and origins—including a new local server port—have separate libraries. See [storage, location and migration details](docs/usage.md#locations-and-provenance).

## Further reading

- [Using Shelfer](docs/usage.md): photo review, original downloads, locations, privacy and storage.
- [Development](docs/development.md): real-photo setup, secret handling, verification with `pnpm build` and source layout.
- [Deployment](docs/deployment.md): hosted URLs, Vercel access, domains and production configuration. All deployments require Vercel Authentication because it protects the shared model endpoint.
