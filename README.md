<p align="center">
  <img src="logo.png" alt="Shelfer" width="240">
  <br>
  <!-- repo-tagline:start -->
  <strong>📸 Turn shelf photos into product and price records 🛒</strong>
  <!-- repo-tagline:end -->
</p>

<p align="center">
  <a href="https://github.com/tsilva/shelfer/actions/workflows/ci.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/tsilva/shelfer/ci.yml?branch=main&amp;label=CI" alt="CI workflow status on main" /></a>
  <a href="https://github.com/tsilva/shelfer/actions/workflows/production-delivery.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/tsilva/shelfer/production-delivery.yml?branch=main&amp;label=Deploy" alt="Production delivery workflow status on main" /></a>
  <a href="https://github.com/tsilva/shelfer/blob/main/package.json"><img src="https://img.shields.io/badge/Node.js-24.x-blue" alt="Node.js 24.x" /></a>
  <a href="https://github.com/tsilva/shelfer/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue" alt="MIT license" /></a>
</p>

# Shelfer

Shelfer compares a shelf price with prices you have saved. Draw around a
product and its matching price tag to make a **Query**. Use **Catalog** to
review and save observations for future comparisons.

## Try it locally

Use Node.js 24 and pnpm 10.33.0. From the checkout:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev:sample
```

1. Open the printed URL and choose **Try a sample**.
2. Draw a box around a product and its price tag, then tap **Submit query**.
3. Open **Catalog**, select the sample, and choose **Catalog selected**.
   Save an observation, then query again to see a comparison.

The sample has scripted results and works without provider credentials. For
real photos, follow [provider setup](docs/development.md#run-locally). Real
analysis sends a copy to the configured provider and consumes credits.
Your photos and saved observations stay in this browser and origin.
[Using Shelfer](docs/usage.md) explains cataloging, exports, and backups.

## License

[MIT License](LICENSE).
