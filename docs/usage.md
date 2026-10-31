# Using Shelfer

[Back to the README](../README.md)

## Review photos

**Query** and **Catalog** are separate stages. Taking or importing a photo preserves its original file and opens a query workspace. It does not start detection, extraction, matching or cataloging. Choose a store first, then use **Take a photo** or **Choose photos**. JPG, PNG and WebP are supported, up to 20 MB each and eight files per selection.

Draw one rectangle with your finger around a product and its matching price tag. The dashed rectangle is your draft selection, not a verified observation. Redraw it if needed, then tap **Submit query**. Drawing and redrawing never submit automatically. Submitting verifies only the selected crop, then opens price matches from your saved observations. Missing, uncertain, mismatched and one-sided crops are rejected with an explanation. Only complete, verified pairs appear as result boxes or can be saved.

Queries do not add price observations and have no Save action. Edit → Apply changes corrects the query result without saving it to history; Cancel discards the edit. Use Open photo in Catalog when you want to process it and save observations separately. Opening comparisons and history needs no retailer search. Provider or network errors leave the photo and crop selection available for retry.

Original photos and processing history remain in **Catalog**, including unprocessed photos and failed queries. **Query this photo** creates another crop-query workspace without starting extraction. Download original preserves the exact uploaded bytes, including embedded metadata. Earlier imports with only resized previews remain clearly labelled; reimport the original to preserve it.

Real crop verification uses `deepseek/deepseek-v4.1-flash-1017` through the server and consumes provider credits. Original files stay in browser storage; only an analysis copy is sent when you submit. The key never reaches the browser. API requests are capped at 4 MiB. The illustrated sample uses scripted results and does not measure accuracy or latency.

## Catalog stored photos

In **Catalog**, select stored photos and tap **Catalog selected**, or choose **Catalog photo** on a single photo. Whole-photo extraction starts only after this explicit action. It processes the selected photos as a queue in the background while the app is open; foreground crop queries get priority for the next extraction slot. Verified product-and-price pairs are prepared for review, independently of the query workspace.

**Pause cataloging** stops the active extraction and retains stored photos, completed pairs and queued jobs. **Resume pending** resumes unfinished work. Queue status and whether a scan is a query or a catalog job are stored in IndexedDB. Reloading or closing the app interrupts browser-side work; unfinished jobs are displayed for explicit resumption rather than starting provider requests on page load.

Use **Review catalog results** to inspect names, prices, pack sizes, unit prices and offer conditions. **Save** or **Save all** adds approved observations to the catalog used by queries. Save all skips open edits. Cataloging does not automatically approve or save observations. Query results cannot mark a whole photo as cataloged. Failed or empty cataloging runs remain in processing history and can be retried later.

Photo SHA-256 identifies exact original bytes. Extraction pipeline version 6 preserves the complete-product-and-price-pair policy. A lightweight visual descriptor can suggest identity, never reuse a price or approve a match; it is not a learned embedding. Completed processing records remain available in history. Reimporting the same file does not start or reuse extraction automatically. Catalog jobs retain each import batch’s store provenance. The UI revision is separate from the extraction pipeline version.

## Compare saved prices

After a valid submitted crop, matches are computed locally from approved observations in this browser. Exact matches require the same normalized product name, brand and equivalent pack size. Similar products are labelled and may differ in variant, ingredients or quality. Prices are ranked per kg, L or unit when supported; otherwise exact packs use their selling price and unsupported pack comparisons are marked. Currencies and sample/real records stay separate. Every match shows its store, observation date and conditions.

Guidance is relative to your catalog. **Compare before buying** means a lower exact price was saved. **Consider buying** requires exact saved matches at two or more stores in the last 30 days, with the query price at or below them. Conditions prompt a check, older query photos ask for today’s shelf price, and limited evidence yields **Not enough saved prices yet**. Dates and availability still need review: a saved observation is not proof of a current offer.

**History** groups products and equivalent packs across stores, retaining every saved price, import date and condition in a chronological table. Repeated scans become observations only when explicitly saved. Dates are import timestamps, not inferred EXIF capture dates. Export includes all saved observations and provenance. Editing a saved record preserves its previous version until Save succeeds.

## Locations and provenance

The seed catalogue covers six verified chain branches in **Espinho municipality, Aveiro district, Portugal**: Continente Bom Dia, Lidl, Mercadona, Pingo Doce Rua 21, Pingo Doce Fosforeira and My Auchan 23. This is a curated starting list, not a live or exhaustive business directory. Add another location using its name and address in the picker. Stable location IDs are separate from photo and scan IDs. Sources, coordinates and the check date are maintained in [`public/locations.js`](../public/locations.js); the picker credits OpenStreetMap for the Mercadona coordinates. Other coordinates come from retailer store pages. Product-price queries use only saved observations; retailer websites are not searched.

**Use nearby** requests one current position through the browser’s permission prompt. With permission already granted, a suggestion runs on page load. The app calculates distances locally; it does not send or persist the device’s GPS coordinates. It selects automatically only within 250 m, with accuracy at most 100 m and enough separation from the next branch to exceed the uncertainty (at least 30 m, otherwise twice the reported accuracy). Ambiguous, distant, denied or unavailable fixes fall back to manual selection. A late result cannot overwrite a manual choice or a different active batch. Current position does not establish where an old photo was taken: proximity selections are explicitly marked as suggestions and can be corrected.

IndexedDB schema version 2 stores `locations`, `photos` (original Blob and preview), `scans` (batch/store/photo references, timestamps, `purpose` (`query` or `catalog`), `catalogStatus`, and verified extraction results) and `approved` observations. The old `captures` cache remains for non-destructive migration. Photo SHA-256 is computed from the original bytes. `capturedAt` is the import timestamp retained for compatibility, not an inferred EXIF capture date; `scannedAt` records each analysis run. The JSON export includes location metadata, scan provenance and approved items; original images are downloaded separately.

Everything is **local to this browser and origin**, with no account sync or cloud image backup. Clearing site data, browser eviction or changing devices can remove access. Storage failures prevent a new upload from becoming a query or catalog job; a later scan-cache failure is shown without deleting its preserved original. Download originals to keep an independent backup. The custom hostname and Vercel hostname have separate photo libraries.
